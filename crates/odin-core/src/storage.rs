use std::path::Path;
use std::sync::Arc;

use async_trait::async_trait;
use futures::TryStreamExt;
use futures::stream::BoxStream;
use tokio_util::sync::CancellationToken;

use crate::{CoreError, EntryKind, FileEntry, Result};

/// Directory listing delivered in batches, so the UI can show the first
/// items of a huge folder or bucket immediately. Batches are not sorted.
pub type EntryStream = BoxStream<'static, Result<Vec<FileEntry>>>;

/// Progress reporting and cancellation for one transfer.
#[derive(Clone)]
pub struct TransferCtl {
    cancel: CancellationToken,
    on_bytes: Arc<dyn Fn(u64) + Send + Sync>,
}

impl TransferCtl {
    pub fn new(cancel: CancellationToken, on_bytes: Arc<dyn Fn(u64) + Send + Sync>) -> Self {
        Self { cancel, on_bytes }
    }

    /// A control that never cancels and ignores progress (tests, simple callers).
    pub fn noop() -> Self {
        Self::new(CancellationToken::new(), Arc::new(|_| {}))
    }

    /// Report `n` more bytes transferred.
    pub fn advance(&self, n: u64) {
        (self.on_bytes)(n);
    }

    /// Return `Err(Cancelled)` once cancellation was requested.
    pub fn checkpoint(&self) -> Result<()> {
        if self.cancel.is_cancelled() {
            Err(CoreError::Cancelled)
        } else {
            Ok(())
        }
    }
}

/// The single abstraction every storage backend implements.
///
/// Paths are backend-specific strings: absolute OS paths for local storage,
/// object keys for S3 (directories end in `/`, the root is `""`).
///
/// Permissions are *not* checked here. The OS or S3 (IAM, bucket policy) is
/// the only authority; `PermissionDenied` errors are surfaced unchanged.
#[async_trait]
pub trait Storage: Send + Sync {
    /// Short identifier, e.g. `"local"` or `"s3"`.
    fn kind(&self) -> &'static str;

    /// Path of `name` inside directory `dir`.
    fn child_path(&self, dir: &str, name: &str) -> String;

    /// Stream the direct children of a directory in batches.
    fn list(&self, dir: &str) -> EntryStream;

    /// Metadata of a single path, `None` if it does not exist.
    async fn stat(&self, path: &str) -> Result<Option<FileEntry>>;

    /// Create directory `name` inside `parent`, returning its path.
    async fn create_dir(&self, parent: &str, name: &str) -> Result<String>;

    /// Delete a file or a directory with everything in it.
    /// Local storage moves items to the system trash; S3 deletes permanently.
    async fn delete(&self, path: &str) -> Result<()>;

    /// Stream the file at `path` to `local_target`, replacing it if it exists.
    /// A failed or cancelled transfer never leaves a partial target behind.
    async fn download_to(&self, path: &str, local_target: &Path, ctl: &TransferCtl) -> Result<()>;

    /// Read up to `len` bytes of the file at `path`, starting at `offset`.
    /// Fewer bytes come back at the end of the file, none past it. Previews use
    /// this, so a huge file is only ever read in small pieces.
    async fn read_range(&self, path: &str, offset: u64, len: u64) -> Result<Vec<u8>>;

    /// Stream `local_file` to `path`, replacing it if it exists.
    async fn upload_from(&self, local_file: &Path, path: &str, ctl: &TransferCtl) -> Result<()>;

    /// Cheap reachability and credentials check.
    async fn check(&self) -> Result<()>;
}

/// Collect a whole listing and sort it: directories first, then by name.
pub async fn list_sorted(storage: &dyn Storage, dir: &str) -> Result<Vec<FileEntry>> {
    let mut all: Vec<FileEntry> = storage.list(dir).try_concat().await?;
    sort_entries(&mut all);
    Ok(all)
}

pub fn sort_entries(entries: &mut [FileEntry]) {
    entries.sort_by(|a, b| match (a.kind, b.kind) {
        (EntryKind::Dir, EntryKind::File) => std::cmp::Ordering::Less,
        (EntryKind::File, EntryKind::Dir) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });
}
