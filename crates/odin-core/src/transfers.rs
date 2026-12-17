//! Background transfer queue: uploads, downloads and local copies with
//! progress, cancellation, bounded concurrency and conflict handling.
//!
//! UI adapters observe it through [`TransferObserver`]; they never drive the
//! byte copying themselves.

use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::sync::Semaphore;
use tokio_util::sync::CancellationToken;

use crate::path::numbered_name;
use crate::storage::TransferCtl;
use crate::{
    CoreError, EntryKind, ErrorInfo, FileEntry, Location, Result, SourceRef, StorageManager,
};

/// Progress events are throttled to at most one per interval per transfer.
const PROGRESS_INTERVAL: Duration = Duration::from_millis(100);
const MAX_KEEP_BOTH: u32 = 999;

/// What to do when the target already exists.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum ConflictPolicy {
    /// Stop in the `conflict` state and let the user decide (see [`TransferQueue::resolve`]).
    Ask,
    Overwrite,
    KeepBoth,
    Skip,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct TransferRequest {
    /// The file to transfer.
    pub source: Location,
    /// Directory to put it in; the file keeps its name.
    pub target_dir: Location,
    pub policy: ConflictPolicy,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum TransferKind {
    Upload,
    Download,
    Copy,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum TransferState {
    Queued,
    Running,
    Done,
    Skipped,
    Cancelled,
    /// The target exists and the policy was `Ask`.
    Conflict {
        /// What is already at the target.
        existing: FileEntry,
        /// The file being transferred, when it could be read (for size and date).
        incoming: Option<FileEntry>,
    },
    Failed {
        error: ErrorInfo,
    },
}

impl TransferState {
    pub fn is_finished(&self) -> bool {
        matches!(
            self,
            Self::Done | Self::Skipped | Self::Cancelled | Self::Failed { .. }
        )
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct TransferInfo {
    pub id: String,
    pub kind: TransferKind,
    pub name: String,
    pub source: Location,
    /// Final target path once resolved, otherwise the target directory.
    pub target: Location,
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub total: Option<u64>,
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub transferred: u64,
    pub state: TransferState,
}

/// Receives every state change and (throttled) progress update.
pub trait TransferObserver: Send + Sync {
    fn update(&self, info: &TransferInfo);
}

struct Job {
    info: TransferInfo,
    request: TransferRequest,
    cancel: CancellationToken,
    progress: Arc<AtomicU64>,
}

pub struct TransferQueue {
    storage: Arc<StorageManager>,
    observer: Arc<dyn TransferObserver>,
    slots: Arc<Semaphore>,
    jobs: Mutex<HashMap<String, Job>>,
}

fn kind_of(req: &TransferRequest) -> Result<TransferKind> {
    match (&req.source.source, &req.target_dir.source) {
        (SourceRef::Local, SourceRef::Local) => Ok(TransferKind::Copy),
        (SourceRef::Local, SourceRef::S3 { .. }) => Ok(TransferKind::Upload),
        (SourceRef::S3 { .. }, SourceRef::Local) => Ok(TransferKind::Download),
        (SourceRef::S3 { .. }, SourceRef::S3 { .. }) => Err(CoreError::Unsupported(
            "bucket to bucket transfers are not supported yet".into(),
        )),
    }
}

fn file_name(path: &str) -> String {
    let trimmed = path.trim_end_matches(['/', '\\']);
    Path::new(trimmed)
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| trimmed.to_string())
}

impl TransferQueue {
    pub fn new(
        storage: Arc<StorageManager>,
        observer: Arc<dyn TransferObserver>,
        concurrency: usize,
    ) -> Arc<Self> {
        Arc::new(Self {
            storage,
            observer,
            slots: Arc::new(Semaphore::new(concurrency.max(1))),
            jobs: Mutex::new(HashMap::new()),
        })
    }

    fn jobs(&self) -> std::sync::MutexGuard<'_, HashMap<String, Job>> {
        // A panic while holding the lock cannot leave the map inconsistent, so recover.
        self.jobs.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Snapshot of all transfers, oldest first is not guaranteed; sort in the UI.
    pub fn list(&self) -> Vec<TransferInfo> {
        self.jobs().values().map(|j| self.snapshot(j)).collect()
    }

    fn snapshot(&self, job: &Job) -> TransferInfo {
        let mut info = job.info.clone();
        info.transferred = job.progress.load(Ordering::Relaxed);
        info
    }

    fn emit(&self, id: &str) {
        let info = self.jobs().get(id).map(|j| self.snapshot(j));
        if let Some(info) = info {
            self.observer.update(&info);
        }
    }

    fn set_state(&self, id: &str, state: TransferState) {
        if let Some(job) = self.jobs().get_mut(id) {
            job.info.state = state;
        }
        self.emit(id);
    }

    /// Validate and queue a transfer. Returns immediately.
    pub async fn enqueue(self: &Arc<Self>, request: TransferRequest) -> Result<TransferInfo> {
        let kind = kind_of(&request)?;
        let src = self.storage.storage(&request.source.source).await?;
        let entry = src
            .stat(&request.source.path)
            .await?
            .ok_or_else(|| CoreError::NotFound(request.source.path.clone()))?;
        if entry.kind == EntryKind::Dir {
            return Err(CoreError::Unsupported(
                "folder transfers are not supported yet".into(),
            ));
        }
        let id = uuid::Uuid::new_v4().to_string();
        let info = TransferInfo {
            id: id.clone(),
            kind,
            name: file_name(&request.source.path),
            source: request.source.clone(),
            target: request.target_dir.clone(),
            total: entry.size,
            transferred: 0,
            state: TransferState::Queued,
        };
        let job = Job {
            info: info.clone(),
            request,
            cancel: CancellationToken::new(),
            progress: Arc::new(AtomicU64::new(0)),
        };
        self.jobs().insert(id.clone(), job);
        self.observer.update(&info);
        self.spawn(id);
        Ok(info)
    }

    /// Continue a transfer that stopped in the `conflict` state.
    pub fn resolve(self: &Arc<Self>, id: &str, policy: ConflictPolicy) -> Result<()> {
        {
            let mut jobs = self.jobs();
            let job = jobs
                .get_mut(id)
                .ok_or_else(|| CoreError::NotFound(format!("transfer {id}")))?;
            if !matches!(job.info.state, TransferState::Conflict { .. }) {
                return Err(CoreError::InvalidInput(
                    "transfer is not waiting for a decision".into(),
                ));
            }
            job.request.policy = policy;
            job.info.target = job.request.target_dir.clone();
            job.info.state = TransferState::Queued;
        }
        self.emit(id);
        self.spawn(id.to_string());
        Ok(())
    }

    pub fn cancel(&self, id: &str) -> Result<()> {
        let conflict = {
            let jobs = self.jobs();
            let job = jobs
                .get(id)
                .ok_or_else(|| CoreError::NotFound(format!("transfer {id}")))?;
            job.cancel.cancel();
            matches!(job.info.state, TransferState::Conflict { .. })
        };
        // A transfer waiting for a decision has no running task to notice the token.
        if conflict {
            self.set_state(id, TransferState::Cancelled);
        }
        Ok(())
    }

    /// Forget finished transfers.
    pub fn clear_finished(&self) {
        self.jobs().retain(|_, j| !j.info.state.is_finished());
    }

    fn spawn(self: &Arc<Self>, id: String) {
        let this = self.clone();
        tokio::spawn(async move {
            let state = match this.run(&id).await {
                Ok(state) => state,
                Err(CoreError::Cancelled) => TransferState::Cancelled,
                Err(e) => TransferState::Failed { error: e.info() },
            };
            this.set_state(&id, state);
        });
    }

    async fn run(self: &Arc<Self>, id: &str) -> Result<TransferState> {
        let (request, cancel, progress) = {
            let jobs = self.jobs();
            let job = jobs
                .get(id)
                .ok_or_else(|| CoreError::NotFound(format!("transfer {id}")))?;
            (
                job.request.clone(),
                job.cancel.clone(),
                job.progress.clone(),
            )
        };

        let _permit = tokio::select! {
            p = self.slots.clone().acquire_owned() => p.map_err(|e| CoreError::Other(e.to_string()))?,
            _ = cancel.cancelled() => return Err(CoreError::Cancelled),
        };
        self.set_state(id, TransferState::Running);

        let src = self.storage.storage(&request.source.source).await?;
        let dst = self.storage.storage(&request.target_dir.source).await?;
        let name = file_name(&request.source.path);

        // Resolve the final target path according to the conflict policy.
        let mut target = dst.child_path(&request.target_dir.path, &name);
        if let Some(existing) = dst.stat(&target).await? {
            match request.policy {
                ConflictPolicy::Ask => {
                    let incoming = src.stat(&request.source.path).await.ok().flatten();
                    return Ok(TransferState::Conflict { existing, incoming });
                }
                ConflictPolicy::Skip => return Ok(TransferState::Skipped),
                ConflictPolicy::Overwrite => {}
                ConflictPolicy::KeepBoth => {
                    let mut n = 1;
                    loop {
                        target = dst.child_path(&request.target_dir.path, &numbered_name(&name, n));
                        if dst.stat(&target).await?.is_none() {
                            break;
                        }
                        n += 1;
                        if n > MAX_KEEP_BOTH {
                            return Err(CoreError::AlreadyExists(target));
                        }
                    }
                }
            }
        }
        if let Some(job) = self.jobs().get_mut(id) {
            job.info.target = Location {
                source: request.target_dir.source.clone(),
                path: target.clone(),
            };
        }

        progress.store(0, Ordering::Relaxed);
        let last_emit = Arc::new(Mutex::new(Instant::now()));
        let weak = Arc::downgrade(self);
        let id_owned = id.to_string();
        let on_bytes = {
            let progress = progress.clone();
            move |n: u64| {
                progress.fetch_add(n, Ordering::Relaxed);
                let mut last = last_emit.lock().unwrap_or_else(|e| e.into_inner());
                if last.elapsed() >= PROGRESS_INTERVAL {
                    *last = Instant::now();
                    drop(last);
                    if let Some(q) = weak.upgrade() {
                        q.emit(&id_owned);
                    }
                }
            }
        };
        let ctl = TransferCtl::new(cancel, Arc::new(on_bytes));

        if matches!(request.target_dir.source, SourceRef::Local) {
            src.download_to(&request.source.path, Path::new(&target), &ctl)
                .await?;
        } else {
            dst.upload_from(Path::new(&request.source.path), &target, &ctl)
                .await?;
        }
        Ok(TransferState::Done)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{ConnectionStore, MemorySecretStore};

    #[derive(Default)]
    struct Recorder(Mutex<Vec<TransferInfo>>);
    impl TransferObserver for Recorder {
        fn update(&self, info: &TransferInfo) {
            self.0.lock().unwrap().push(info.clone());
        }
    }

    fn setup() -> (tempfile::TempDir, Arc<TransferQueue>, Arc<Recorder>) {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::load(dir.path().join("c.json")).unwrap();
        let mgr = Arc::new(StorageManager::new(
            store,
            Arc::new(MemorySecretStore::default()),
        ));
        let rec = Arc::new(Recorder::default());
        (dir, TransferQueue::new(mgr, rec.clone(), 2), rec)
    }

    fn local(p: &Path) -> Location {
        Location {
            source: SourceRef::Local,
            path: p.display().to_string(),
        }
    }

    async fn wait_final(q: &TransferQueue, id: &str) -> TransferInfo {
        for _ in 0..500 {
            let info = q.list().into_iter().find(|t| t.id == id).unwrap();
            if info.state.is_finished() || matches!(info.state, TransferState::Conflict { .. }) {
                return info;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("transfer did not finish");
    }

    #[tokio::test]
    async fn copies_and_handles_conflicts() {
        let (tmp, q, rec) = setup();
        let src_dir = tmp.path().join("src");
        let dst_dir = tmp.path().join("dst");
        std::fs::create_dir_all(&src_dir).unwrap();
        std::fs::create_dir_all(&dst_dir).unwrap();
        std::fs::write(src_dir.join("a.txt"), b"new").unwrap();
        std::fs::write(dst_dir.join("a.txt"), b"old").unwrap();
        let req = |policy| TransferRequest {
            source: local(&src_dir.join("a.txt")),
            target_dir: local(&dst_dir),
            policy,
        };

        // Ask stops in the conflict state without touching the target.
        let t = q.enqueue(req(ConflictPolicy::Ask)).await.unwrap();
        assert_eq!(t.kind, TransferKind::Copy);
        let info = wait_final(&q, &t.id).await;
        assert!(matches!(info.state, TransferState::Conflict { .. }));
        assert_eq!(std::fs::read(dst_dir.join("a.txt")).unwrap(), b"old");

        // Resolving with keep-both writes a numbered copy.
        q.resolve(&t.id, ConflictPolicy::KeepBoth).unwrap();
        let info = wait_final(&q, &t.id).await;
        assert_eq!(info.state, TransferState::Done);
        assert_eq!(info.transferred, 3);
        assert_eq!(std::fs::read(dst_dir.join("a (1).txt")).unwrap(), b"new");

        let t = q.enqueue(req(ConflictPolicy::Skip)).await.unwrap();
        assert_eq!(wait_final(&q, &t.id).await.state, TransferState::Skipped);

        let t = q.enqueue(req(ConflictPolicy::Overwrite)).await.unwrap();
        assert_eq!(wait_final(&q, &t.id).await.state, TransferState::Done);
        assert_eq!(std::fs::read(dst_dir.join("a.txt")).unwrap(), b"new");

        assert!(
            rec.0
                .lock()
                .unwrap()
                .iter()
                .any(|i| i.state == TransferState::Running)
        );
        q.clear_finished();
        assert!(q.list().is_empty());
    }

    #[tokio::test]
    async fn rejects_folders_and_bucket_to_bucket() {
        let (tmp, q, _) = setup();
        let err = q
            .enqueue(TransferRequest {
                source: local(tmp.path()),
                target_dir: local(tmp.path()),
                policy: ConflictPolicy::Ask,
            })
            .await
            .unwrap_err();
        assert!(matches!(err, CoreError::Unsupported(_)));

        let s3 = Location {
            source: SourceRef::S3 {
                connection_id: "x".into(),
            },
            path: "a".into(),
        };
        let req = TransferRequest {
            source: s3.clone(),
            target_dir: s3,
            policy: ConflictPolicy::Ask,
        };
        assert!(matches!(
            q.enqueue(req).await,
            Err(CoreError::Unsupported(_))
        ));
    }
}
