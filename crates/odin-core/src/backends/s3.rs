use std::path::Path;

use async_trait::async_trait;
use futures::{StreamExt, TryStreamExt};
use opendal::{EntryMode, Operator, services};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

use crate::path::{join_key, key_name, normalize_prefix, validate_name};
use crate::storage::{EntryStream, TransferCtl};
use crate::{CoreError, EntryKind, FileEntry, Result, S3ConnectionConfig, Storage};

/// Multipart chunk size. 8 MiB keeps memory bounded while staying well above
/// the 5 MiB S3 minimum part size.
const CHUNK: usize = 8 * 1024 * 1024;
const CONCURRENCY: usize = 4;
const BATCH: usize = 1000;

/// S3-compatible backend (AWS S3, MinIO, Cloudflare R2, Wasabi, ...) built on Apache OpenDAL.
#[derive(Clone)]
pub struct S3Storage {
    op: Operator,
}

impl std::fmt::Debug for S3Storage {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("S3Storage").finish_non_exhaustive()
    }
}

impl S3Storage {
    /// Build a client from a saved connection and its secret key.
    ///
    /// Ambient AWS config files, environment variables and EC2 metadata are
    /// ignored on purpose: only the credentials the user entered are used.
    pub fn new(cfg: &S3ConnectionConfig, secret_access_key: &str) -> Result<Self> {
        let mut b = services::S3::default()
            .bucket(&cfg.bucket)
            .region(cfg.region.as_deref().unwrap_or("us-east-1"))
            .access_key_id(&cfg.access_key_id)
            .secret_access_key(secret_access_key)
            .disable_config_load()
            .disable_ec2_metadata();
        if let Some(ep) = cfg.endpoint.as_deref() {
            b = b.endpoint(ep);
        }
        if let Some(root) = cfg.root.as_deref() {
            b = b.root(&format!("/{}", normalize_prefix(root)));
        }
        if !cfg.path_style {
            b = b.enable_virtual_host_style();
        }
        Ok(Self {
            op: Operator::new(b)?,
        })
    }

    /// Ask the server which region a bucket lives in (AWS and compatible services).
    pub async fn detect_region(endpoint: Option<&str>, bucket: &str) -> Option<String> {
        let ep = endpoint.unwrap_or("https://s3.amazonaws.com");
        services::S3::detect_region(ep, bucket).await
    }
}

fn to_entry(path: String, meta: &opendal::Metadata) -> FileEntry {
    let kind = if meta.mode() == EntryMode::DIR {
        EntryKind::Dir
    } else {
        EntryKind::File
    };
    let name = key_name(&path);
    FileEntry {
        hidden: name.starts_with('.'),
        name,
        size: (kind == EntryKind::File).then(|| meta.content_length()),
        modified_ms: meta
            .last_modified()
            .and_then(|t| crate::model::epoch_ms(t.into())),
        path,
        kind,
    }
}

#[async_trait]
impl Storage for S3Storage {
    fn kind(&self) -> &'static str {
        "s3"
    }

    fn child_path(&self, dir: &str, name: &str) -> String {
        join_key(dir, name)
    }

    fn list(&self, dir: &str) -> EntryStream {
        let op = self.op.clone();
        let prefix = normalize_prefix(dir);
        let lister = async move { op.lister(&prefix).await.map(|l| (l, prefix)) };
        Box::pin(
            futures::stream::once(lister)
                .map_ok(|(lister, prefix)| {
                    lister
                        .try_filter_map(move |e| {
                            let path = e.path().trim_start_matches('/').to_string();
                            // Skip the directory marker of the listed prefix itself.
                            let keep = !(path.is_empty() || path == prefix);
                            futures::future::ready(Ok(keep.then(|| to_entry(path, e.metadata()))))
                        })
                        .map_err(CoreError::from)
                })
                .map_err(CoreError::from)
                .try_flatten()
                .try_chunks(BATCH)
                .map_err(|e| e.1),
        )
    }

    async fn stat(&self, path: &str) -> Result<Option<FileEntry>> {
        let key = path.trim_start_matches('/');
        match self.op.stat(key).await {
            Ok(m) => Ok(Some(to_entry(key.to_string(), &m))),
            Err(e) if e.kind() == opendal::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    async fn read_range(&self, path: &str, offset: u64, len: u64) -> Result<Vec<u8>> {
        let key = path.trim_start_matches('/');
        if len == 0 {
            return Ok(Vec::new());
        }
        // `limit` accepts the end of the object inside the range; a plain bounded range would not.
        match self.op.read_with(key).range(offset..).limit(len).await {
            Ok(buf) => Ok(buf.to_vec()),
            Err(e) if e.kind() == opendal::ErrorKind::RangeNotSatisfied => Ok(Vec::new()),
            Err(e) => Err(e.into()),
        }
    }

    async fn create_dir(&self, parent: &str, name: &str) -> Result<String> {
        validate_name(name)?;
        let key = format!("{}/", join_key(parent, name));
        self.op.create_dir(&key).await?;
        Ok(key)
    }

    async fn delete(&self, path: &str) -> Result<()> {
        let p = path.trim_start_matches('/');
        if p.is_empty() {
            return Err(CoreError::InvalidInput(
                "refusing to delete the bucket root".into(),
            ));
        }
        if p.ends_with('/') {
            self.op.delete_with(p).recursive(true).await?;
            // Servers with real directories (SeaweedFS, some MinIO setups) ignore deleting a
            // folder marker while the folder still has objects, so the empty folder stays
            // listed. Delete the marker once more now that the folder is empty; on AWS this
            // is a harmless no-op.
            self.op.delete(p).await?;
        } else {
            self.op.delete(p).await?;
        }
        Ok(())
    }

    async fn download_to(&self, path: &str, local_target: &Path, ctl: &TransferCtl) -> Result<()> {
        let key = path.trim_start_matches('/').to_string();
        let tmp = super::part_path(local_target);
        let res: Result<()> = async {
            let reader = self
                .op
                .reader_with(&key)
                .chunk(CHUNK)
                .concurrent(CONCURRENCY)
                .await?;
            let mut stream = reader.into_bytes_stream(..).await?;
            let mut file = tokio::fs::File::create(&tmp).await?;
            while let Some(chunk) = stream.try_next().await? {
                ctl.checkpoint()?;
                file.write_all(&chunk).await?;
                ctl.advance(chunk.len() as u64);
            }
            file.flush().await?;
            file.sync_all().await?;
            Ok(())
        }
        .await;
        super::finish_part(&tmp, local_target, res).await
    }

    async fn upload_from(&self, local_file: &Path, path: &str, ctl: &TransferCtl) -> Result<()> {
        let key = path.trim_start_matches('/');
        let mut file = tokio::fs::File::open(local_file).await?;
        let mut w = self
            .op
            .writer_with(key)
            .chunk(CHUNK)
            .concurrent(CONCURRENCY)
            .await?;
        let mut buf = vec![0u8; CHUNK];
        let res: Result<()> = async {
            loop {
                ctl.checkpoint()?;
                let n = file.read(&mut buf).await?;
                if n == 0 {
                    break;
                }
                w.write(buf[..n].to_vec()).await?;
                ctl.advance(n as u64);
            }
            Ok(())
        }
        .await;
        match res {
            Ok(()) => {
                w.close().await?;
                Ok(())
            }
            Err(e) => {
                // Abort removes already uploaded multipart parts so they are not billed.
                let _ = w.abort().await;
                Err(e)
            }
        }
    }

    async fn check(&self) -> Result<()> {
        let mut lister = self.op.lister("").await?;
        if let Some(r) = lister.next().await {
            r?;
        }
        Ok(())
    }
}
