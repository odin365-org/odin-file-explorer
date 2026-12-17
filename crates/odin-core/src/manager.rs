use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::RwLock;

use crate::backends::{LocalStorage, S3Storage};
use crate::connections::S3Provider;
use crate::storage::EntryStream;
use crate::{
    ConnectionStore, CoreError, FileEntry, Result, S3ConnectionConfig, S3ConnectionInput,
    SecretStore, SourceRef, Storage,
};

/// Facade used by every UI adapter. Owns connection profiles, secrets and
/// cached backend instances, and resolves a [`SourceRef`] to a [`Storage`].
pub struct StorageManager {
    local: Arc<LocalStorage>,
    connections: RwLock<ConnectionStore>,
    secrets: Arc<dyn SecretStore>,
    cache: RwLock<HashMap<String, Arc<dyn Storage>>>,
}

impl StorageManager {
    pub fn new(connections: ConnectionStore, secrets: Arc<dyn SecretStore>) -> Self {
        Self {
            local: Arc::new(LocalStorage::new()),
            connections: RwLock::new(connections),
            secrets,
            cache: RwLock::new(HashMap::new()),
        }
    }

    pub async fn storage(&self, source: &SourceRef) -> Result<Arc<dyn Storage>> {
        match source {
            SourceRef::Local => Ok(self.local.clone()),
            SourceRef::S3 { connection_id } => self.s3(connection_id).await,
        }
    }

    async fn s3(&self, id: &str) -> Result<Arc<dyn Storage>> {
        if let Some(s) = self.cache.read().await.get(id) {
            return Ok(s.clone());
        }
        let cfg = self.connections.read().await.get(id)?.clone();
        let secret = self
            .secrets
            .get(id)?
            .ok_or_else(|| CoreError::Secret(format!("no secret stored for connection {id}")))?;
        let s: Arc<dyn Storage> = Arc::new(S3Storage::new(&cfg, &secret)?);
        self.cache.write().await.insert(id.to_string(), s.clone());
        Ok(s)
    }

    // ---- connections -------------------------------------------------------

    pub async fn list_connections(&self) -> Vec<S3ConnectionConfig> {
        self.connections.read().await.all().to_vec()
    }

    /// Validate input and fill in the region (R2 uses `auto`, others are detected).
    async fn prepare(input: S3ConnectionInput, id: String) -> Result<S3ConnectionConfig> {
        input.validate()?;
        let mut cfg = input.into_config(id);
        if cfg.region.is_none() {
            cfg.region = match cfg.provider {
                S3Provider::R2 => Some("auto".into()),
                _ => S3Storage::detect_region(cfg.endpoint.as_deref(), &cfg.bucket).await,
            };
        }
        Ok(cfg)
    }

    /// Try to reach the bucket without saving anything. When `existing_id` is
    /// set and no secret is given, the stored secret is used.
    pub async fn test_connection(
        &self,
        input: S3ConnectionInput,
        existing_id: Option<&str>,
    ) -> Result<()> {
        let secret = match (input.secret_access_key.as_deref(), existing_id) {
            (Some(s), _) if !s.is_empty() => s.to_string(),
            (_, Some(id)) => self.secrets.get(id)?.unwrap_or_default(),
            _ => {
                return Err(CoreError::InvalidInput(
                    "secretAccessKey is required".into(),
                ));
            }
        };
        let cfg = Self::prepare(input, String::new()).await?;
        S3Storage::new(&cfg, &secret)?.check().await
    }

    pub async fn add_connection(&self, input: S3ConnectionInput) -> Result<S3ConnectionConfig> {
        let secret = input
            .secret_access_key
            .clone()
            .filter(|s| !s.is_empty())
            .ok_or_else(|| CoreError::InvalidInput("secretAccessKey is required".into()))?;
        let cfg = Self::prepare(input, uuid::Uuid::new_v4().to_string()).await?;
        self.secrets.set(&cfg.id, &secret)?;
        if let Err(e) = self.connections.write().await.upsert(cfg.clone()) {
            let _ = self.secrets.delete(&cfg.id);
            return Err(e);
        }
        Ok(cfg)
    }

    pub async fn update_connection(
        &self,
        id: &str,
        input: S3ConnectionInput,
    ) -> Result<S3ConnectionConfig> {
        self.connections.read().await.get(id)?;
        let new_secret = input.secret_access_key.clone().filter(|s| !s.is_empty());
        let cfg = Self::prepare(input, id.to_string()).await?;
        if let Some(secret) = new_secret {
            self.secrets.set(id, &secret)?;
        }
        self.connections.write().await.upsert(cfg.clone())?;
        self.cache.write().await.remove(id);
        Ok(cfg)
    }

    pub async fn remove_connection(&self, id: &str) -> Result<()> {
        self.connections.write().await.remove(id)?;
        self.cache.write().await.remove(id);
        self.secrets.delete(id)
    }

    // ---- file operations ---------------------------------------------------

    pub async fn list(&self, source: &SourceRef, path: &str) -> Result<EntryStream> {
        Ok(self.storage(source).await?.list(path))
    }

    pub async fn stat(&self, source: &SourceRef, path: &str) -> Result<Option<FileEntry>> {
        self.storage(source).await?.stat(path).await
    }

    pub async fn read_range(
        &self,
        source: &SourceRef,
        path: &str,
        offset: u64,
        len: u64,
    ) -> Result<Vec<u8>> {
        self.storage(source)
            .await?
            .read_range(path, offset, len)
            .await
    }

    pub async fn create_dir(&self, source: &SourceRef, parent: &str, name: &str) -> Result<String> {
        self.storage(source).await?.create_dir(parent, name).await
    }

    pub async fn delete(&self, source: &SourceRef, path: &str) -> Result<()> {
        self.storage(source).await?.delete(path).await
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::MemorySecretStore;

    fn input() -> S3ConnectionInput {
        S3ConnectionInput {
            name: "MinIO".into(),
            provider: S3Provider::Minio,
            endpoint: Some("http://127.0.0.1:9".into()),
            region: Some("us-east-1".into()),
            bucket: "b".into(),
            root: None,
            access_key_id: "ak".into(),
            secret_access_key: Some("sk".into()),
            path_style: true,
        }
    }

    fn manager(secrets: Arc<MemorySecretStore>) -> (tempfile::TempDir, StorageManager) {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::load(dir.path().join("c.json")).unwrap();
        (dir, StorageManager::new(store, secrets))
    }

    #[tokio::test]
    async fn connection_lifecycle_keeps_secret_in_secret_store() {
        let secrets = Arc::new(MemorySecretStore::default());
        let (_dir, m) = manager(secrets.clone());

        let c = m.add_connection(input()).await.unwrap();
        assert_eq!(secrets.get(&c.id).unwrap().as_deref(), Some("sk"));

        let mut upd = input();
        upd.name = "Renamed".into();
        upd.secret_access_key = None;
        let c2 = m.update_connection(&c.id, upd).await.unwrap();
        assert_eq!(c2.name, "Renamed");
        assert_eq!(
            secrets.get(&c.id).unwrap().as_deref(),
            Some("sk"),
            "secret kept"
        );

        m.remove_connection(&c.id).await.unwrap();
        assert!(m.list_connections().await.is_empty());
        assert!(secrets.get(&c.id).unwrap().is_none());
    }

    #[tokio::test]
    async fn r2_region_defaults_to_auto() {
        let (_dir, m) = manager(Arc::new(MemorySecretStore::default()));
        let mut i = input();
        i.provider = S3Provider::R2;
        i.region = None;
        assert_eq!(
            m.add_connection(i).await.unwrap().region.as_deref(),
            Some("auto")
        );
    }

    #[tokio::test]
    async fn add_requires_secret() {
        let (_dir, m) = manager(Arc::new(MemorySecretStore::default()));
        let mut i = input();
        i.secret_access_key = None;
        assert!(m.add_connection(i).await.is_err());
    }
}
