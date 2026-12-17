pub mod local;
pub mod s3;

use std::path::{Path, PathBuf};

pub use local::LocalStorage;
pub use s3::S3Storage;

use crate::Result;

/// Temporary sibling used while a file is being written: `name.ext.odin-part`.
pub(crate) fn part_path(target: &Path) -> PathBuf {
    let mut name = target
        .file_name()
        .map(|n| n.to_os_string())
        .unwrap_or_default();
    name.push(".odin-part");
    target.with_file_name(name)
}

/// Move a finished temp file into place, or remove it when the transfer failed.
pub(crate) async fn finish_part(tmp: &Path, target: &Path, res: Result<()>) -> Result<()> {
    match res {
        Ok(()) => {
            if let Err(e) = tokio::fs::rename(tmp, target).await {
                let _ = tokio::fs::remove_file(tmp).await;
                return Err(e.into());
            }
            Ok(())
        }
        Err(e) => {
            let _ = tokio::fs::remove_file(tmp).await;
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn part_path_keeps_full_name() {
        let p = super::part_path(std::path::Path::new("/tmp/archive.tar.gz"));
        assert_eq!(p, std::path::Path::new("/tmp/archive.tar.gz.odin-part"));
    }
}
