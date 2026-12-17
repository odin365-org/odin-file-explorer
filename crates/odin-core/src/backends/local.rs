use std::path::{Path, PathBuf};

use async_trait::async_trait;
use futures::stream;
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};

use crate::path::validate_name;
use crate::storage::{EntryStream, TransferCtl};
use crate::{CoreError, EntryKind, FileEntry, Place, PlaceKind, Result, Storage};

const BATCH: usize = 512;
const COPY_BUF: usize = 1024 * 1024;
/// Upper bound for the buffer `read_range` reserves up front.
const RANGE_PREALLOC: u64 = 4 * 1024 * 1024;

/// Local filesystem backend. Paths are absolute OS paths.
#[derive(Debug, Default, Clone)]
pub struct LocalStorage;

impl LocalStorage {
    pub fn new() -> Self {
        Self
    }

    fn abs(path: &str) -> Result<PathBuf> {
        let p = PathBuf::from(path);
        if !p.is_absolute() {
            return Err(CoreError::InvalidInput(format!(
                "path must be absolute: {path}"
            )));
        }
        Ok(p)
    }

    /// Quick-access places for the sidebar: well-known user folders and drives.
    pub fn places(home: Option<PathBuf>) -> Vec<Place> {
        let mut out = Vec::new();
        if let Some(home) = home {
            out.push(place(PlaceKind::Home, &home));
            for (kind, sub) in [
                (PlaceKind::Desktop, "Desktop"),
                (PlaceKind::Documents, "Documents"),
                (PlaceKind::Downloads, "Downloads"),
                (PlaceKind::Pictures, "Pictures"),
            ] {
                let p = home.join(sub);
                if p.is_dir() {
                    out.push(place(kind, &p));
                }
            }
        }
        out.extend(drives());
        out
    }
}

fn place(kind: PlaceKind, p: &Path) -> Place {
    let label = p
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| p.display().to_string());
    Place {
        kind,
        label,
        path: p.display().to_string(),
    }
}

#[cfg(windows)]
fn drives() -> Vec<Place> {
    (b'A'..=b'Z')
        .map(|c| format!("{}:\\", c as char))
        .filter(|d| Path::new(d).exists())
        .map(|d| Place {
            kind: PlaceKind::Drive,
            label: d.clone(),
            path: d,
        })
        .collect()
}

#[cfg(not(windows))]
fn drives() -> Vec<Place> {
    let mut v = vec![Place {
        kind: PlaceKind::Drive,
        label: "/".into(),
        path: "/".into(),
    }];
    for base in ["/Volumes", "/media", "/mnt"] {
        if let Ok(rd) = std::fs::read_dir(base) {
            for e in rd.flatten() {
                if e.path().is_dir() {
                    v.push(place(PlaceKind::Drive, &e.path()));
                }
            }
        }
    }
    v
}

fn is_hidden(name: &str, meta: &std::fs::Metadata) -> bool {
    if name.starts_with('.') {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
        if meta.file_attributes() & FILE_ATTRIBUTE_HIDDEN != 0 {
            return true;
        }
    }
    #[cfg(target_os = "macos")]
    {
        use std::os::macos::fs::MetadataExt;
        const UF_HIDDEN: u32 = 0x8000;
        if meta.st_flags() & UF_HIDDEN != 0 {
            return true;
        }
    }
    let _ = meta;
    false
}

fn to_entry(path: &Path, meta: &std::fs::Metadata) -> FileEntry {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.display().to_string());
    let kind = if meta.is_dir() {
        EntryKind::Dir
    } else {
        EntryKind::File
    };
    FileEntry {
        hidden: is_hidden(&name, meta),
        name,
        path: path.display().to_string(),
        kind,
        size: (kind == EntryKind::File).then_some(meta.len()),
        modified_ms: meta.modified().ok().and_then(crate::model::epoch_ms),
    }
}

/// Metadata following symlinks; falls back to the link itself when it is broken.
async fn meta_of(path: &Path) -> std::io::Result<std::fs::Metadata> {
    match tokio::fs::metadata(path).await {
        Ok(m) => Ok(m),
        Err(_) => tokio::fs::symlink_metadata(path).await,
    }
}

/// Chunked copy with progress, cancellation and an atomic rename at the end.
async fn copy_file(from: &Path, to: &Path, ctl: &TransferCtl) -> Result<()> {
    let tmp = crate::backends::part_path(to);
    let res: Result<()> = async {
        let mut src = tokio::fs::File::open(from).await?;
        let mut dst = tokio::fs::File::create(&tmp).await?;
        let mut buf = vec![0u8; COPY_BUF];
        loop {
            ctl.checkpoint()?;
            let n = src.read(&mut buf).await?;
            if n == 0 {
                break;
            }
            dst.write_all(&buf[..n]).await?;
            ctl.advance(n as u64);
        }
        dst.flush().await?;
        dst.sync_all().await?;
        Ok(())
    }
    .await;
    crate::backends::finish_part(&tmp, to, res).await
}

#[async_trait]
impl Storage for LocalStorage {
    fn kind(&self) -> &'static str {
        "local"
    }

    fn child_path(&self, dir: &str, name: &str) -> String {
        Path::new(dir).join(name).display().to_string()
    }

    fn list(&self, dir: &str) -> EntryStream {
        let dir = dir.to_string();
        Box::pin(stream::try_unfold(None::<tokio::fs::ReadDir>, move |rd| {
            let dir = dir.clone();
            async move {
                let mut rd = match rd {
                    Some(rd) => rd,
                    None => tokio::fs::read_dir(Self::abs(&dir)?).await?,
                };
                let mut batch = Vec::with_capacity(BATCH);
                while batch.len() < BATCH {
                    let Some(e) = rd.next_entry().await? else {
                        break;
                    };
                    // Unreadable entries are skipped, not fatal.
                    if let Ok(meta) = meta_of(&e.path()).await {
                        batch.push(to_entry(&e.path(), &meta));
                    }
                }
                Ok(if batch.is_empty() {
                    None
                } else {
                    Some((batch, Some(rd)))
                })
            }
        }))
    }

    async fn stat(&self, path: &str) -> Result<Option<FileEntry>> {
        let p = Self::abs(path)?;
        match meta_of(&p).await {
            Ok(m) => Ok(Some(to_entry(&p, &m))),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    async fn read_range(&self, path: &str, offset: u64, len: u64) -> Result<Vec<u8>> {
        let p = Self::abs(path)?;
        let mut file = tokio::fs::File::open(&p).await?;
        file.seek(std::io::SeekFrom::Start(offset)).await?;
        let mut buf = Vec::with_capacity(usize::try_from(len.min(RANGE_PREALLOC)).unwrap_or(0));
        file.take(len).read_to_end(&mut buf).await?;
        Ok(buf)
    }

    async fn create_dir(&self, parent: &str, name: &str) -> Result<String> {
        validate_name(name)?;
        let p = Self::abs(parent)?.join(name);
        tokio::fs::create_dir(&p).await?;
        Ok(p.display().to_string())
    }

    async fn delete(&self, path: &str) -> Result<()> {
        let p = Self::abs(path)?;
        if p.parent().is_none() {
            return Err(CoreError::InvalidInput(
                "refusing to delete a filesystem root".into(),
            ));
        }
        tokio::task::spawn_blocking(move || trash::delete(&p))
            .await
            .map_err(|e| CoreError::Other(e.to_string()))?
            .map_err(|e| CoreError::Other(format!("move to trash failed: {e}")))
    }

    async fn download_to(&self, path: &str, local_target: &Path, ctl: &TransferCtl) -> Result<()> {
        copy_file(&Self::abs(path)?, local_target, ctl).await
    }

    async fn upload_from(&self, local_file: &Path, path: &str, ctl: &TransferCtl) -> Result<()> {
        copy_file(local_file, &Self::abs(path)?, ctl).await
    }

    async fn check(&self) -> Result<()> {
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::list_sorted;

    #[tokio::test]
    async fn list_create_copy_roundtrip() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().display().to_string();
        let s = LocalStorage::new();

        std::fs::write(tmp.path().join("b.txt"), b"hello").unwrap();
        std::fs::write(tmp.path().join(".hidden"), b"").unwrap();
        let dir = s.create_dir(&root, "a-dir").await.unwrap();

        let items = list_sorted(&s, &root).await.unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].kind, EntryKind::Dir, "directories come first");
        let b = items.iter().find(|e| e.name == "b.txt").unwrap();
        assert_eq!(b.size, Some(5));
        assert!(!b.hidden);
        assert!(items.iter().find(|e| e.name == ".hidden").unwrap().hidden);

        let target = s.child_path(&dir, "b.txt");
        s.upload_from(&tmp.path().join("b.txt"), &target, &TransferCtl::noop())
            .await
            .unwrap();
        assert_eq!(std::fs::read(&target).unwrap(), b"hello");
        assert!(s.stat(&target).await.unwrap().is_some());
        assert!(
            s.stat(&s.child_path(&dir, "missing"))
                .await
                .unwrap()
                .is_none()
        );
    }

    #[tokio::test]
    async fn lists_large_directories_in_batches() {
        use futures::StreamExt;
        let tmp = tempfile::tempdir().unwrap();
        for i in 0..1200 {
            std::fs::write(tmp.path().join(format!("f{i}")), b"").unwrap();
        }
        let batches: Vec<_> = LocalStorage::new()
            .list(&tmp.path().display().to_string())
            .collect()
            .await;
        assert_eq!(batches.len(), 3);
        assert_eq!(
            batches.into_iter().map(|b| b.unwrap().len()).sum::<usize>(),
            1200
        );
    }

    #[tokio::test]
    async fn cancelled_copy_leaves_no_partial_file() {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src.bin");
        std::fs::write(&src, vec![0u8; 3 * COPY_BUF]).unwrap();
        let target = tmp.path().join("dst.bin");
        let cancel = tokio_util::sync::CancellationToken::new();
        cancel.cancel();
        let ctl = TransferCtl::new(cancel, std::sync::Arc::new(|_| {}));
        let err = copy_file(&src, &target, &ctl).await.unwrap_err();
        assert!(matches!(err, CoreError::Cancelled));
        assert_eq!(
            std::fs::read_dir(tmp.path()).unwrap().count(),
            1,
            "only the source remains"
        );
    }

    #[tokio::test]
    async fn rejects_relative_paths_and_bad_names() {
        use futures::StreamExt;
        let s = LocalStorage::new();
        let first = s.list("relative/path").next().await.unwrap();
        assert!(matches!(first, Err(CoreError::InvalidInput(_))));
        let tmp = tempfile::tempdir().unwrap();
        assert!(
            s.create_dir(&tmp.path().display().to_string(), "../escape")
                .await
                .is_err()
        );
    }
}
