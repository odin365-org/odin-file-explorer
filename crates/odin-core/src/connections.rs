use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::{CoreError, Result};

/// Hint for the UI (icons, default endpoints). Does not change behaviour.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "lowercase")]
pub enum S3Provider {
    #[default]
    Aws,
    Minio,
    R2,
    Wasabi,
    Other,
}

/// A saved S3 connection. Contains **no secrets**: the secret access key
/// lives in the OS keychain, keyed by `id`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct S3ConnectionConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub provider: S3Provider,
    /// Custom endpoint (MinIO, R2, Wasabi, ...). `None` for AWS.
    pub endpoint: Option<String>,
    /// Resolved when the connection is saved (auto-detected if left empty).
    pub region: Option<String>,
    pub bucket: String,
    /// Optional key prefix to treat as the root of this connection.
    pub root: Option<String>,
    pub access_key_id: String,
    /// Use path-style addressing (`endpoint/bucket/key`). Required by most MinIO setups.
    #[serde(default = "default_true")]
    pub path_style: bool,
}

fn default_true() -> bool {
    true
}

/// What the UI sends when creating, updating or testing a connection.
#[derive(Debug, Clone, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct S3ConnectionInput {
    pub name: String,
    #[serde(default)]
    pub provider: S3Provider,
    pub endpoint: Option<String>,
    pub region: Option<String>,
    pub bucket: String,
    pub root: Option<String>,
    pub access_key_id: String,
    /// `None` on update keeps the stored secret.
    pub secret_access_key: Option<String>,
    /// The UI picks the default per provider: virtual-host for AWS, path-style for MinIO.
    pub path_style: bool,
}

impl S3ConnectionInput {
    pub fn validate(&self) -> Result<()> {
        let missing = |f: &str| CoreError::InvalidInput(format!("{f} is required"));
        if self.name.trim().is_empty() {
            return Err(missing("name"));
        }
        if self.bucket.trim().is_empty() {
            return Err(missing("bucket"));
        }
        if self.access_key_id.trim().is_empty() {
            return Err(missing("accessKeyId"));
        }
        if let Some(ep) = self.endpoint.as_deref().filter(|e| !e.trim().is_empty())
            && !(ep.starts_with("https://") || ep.starts_with("http://"))
        {
            return Err(CoreError::InvalidInput(
                "endpoint must start with http(s)://".into(),
            ));
        }
        Ok(())
    }

    pub fn into_config(self, id: String) -> S3ConnectionConfig {
        let clean = |o: Option<String>| o.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
        S3ConnectionConfig {
            id,
            name: self.name.trim().to_string(),
            provider: self.provider,
            endpoint: clean(self.endpoint).map(|e| e.trim_end_matches('/').to_string()),
            region: clean(self.region),
            bucket: self.bucket.trim().to_string(),
            root: clean(self.root),
            access_key_id: self.access_key_id.trim().to_string(),
            path_style: self.path_style,
        }
    }
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct ConnectionsFile {
    #[serde(default = "version")]
    version: u32,
    #[serde(default)]
    connections: Vec<S3ConnectionConfig>,
}

fn version() -> u32 {
    1
}

/// Persists connection profiles as JSON in the app config directory.
#[derive(Debug)]
pub struct ConnectionStore {
    file: PathBuf,
    items: Vec<S3ConnectionConfig>,
}

impl ConnectionStore {
    pub fn load(file: impl Into<PathBuf>) -> Result<Self> {
        let file = file.into();
        let items = match std::fs::read(&file) {
            Ok(bytes) => serde_json::from_slice::<ConnectionsFile>(&bytes)?.connections,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Vec::new(),
            Err(e) => return Err(e.into()),
        };
        Ok(Self { file, items })
    }

    pub fn all(&self) -> &[S3ConnectionConfig] {
        &self.items
    }

    pub fn get(&self, id: &str) -> Result<&S3ConnectionConfig> {
        self.items
            .iter()
            .find(|c| c.id == id)
            .ok_or_else(|| CoreError::NotFound(format!("connection {id}")))
    }

    pub fn upsert(&mut self, cfg: S3ConnectionConfig) -> Result<()> {
        match self.items.iter_mut().find(|c| c.id == cfg.id) {
            Some(existing) => *existing = cfg,
            None => self.items.push(cfg),
        }
        self.save()
    }

    pub fn remove(&mut self, id: &str) -> Result<()> {
        let before = self.items.len();
        self.items.retain(|c| c.id != id);
        if before == self.items.len() {
            return Err(CoreError::NotFound(format!("connection {id}")));
        }
        self.save()
    }

    fn save(&self) -> Result<()> {
        if let Some(dir) = self.file.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let body = serde_json::to_vec_pretty(&ConnectionsFile {
            version: version(),
            connections: self.items.clone(),
        })?;
        write_atomic(&self.file, &body)
    }
}

fn write_atomic(path: &Path, body: &[u8]) -> Result<()> {
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, body)?;
    // No secrets in here, but bucket names and key ids are nobody else's business.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600))?;
    }
    std::fs::rename(&tmp, path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input() -> S3ConnectionInput {
        S3ConnectionInput {
            name: " Test ".into(),
            provider: S3Provider::Minio,
            endpoint: Some("http://localhost:9000/".into()),
            region: Some("".into()),
            bucket: "bucket".into(),
            root: None,
            access_key_id: "AKIA".into(),
            secret_access_key: Some("secret".into()),
            path_style: true,
        }
    }

    #[test]
    fn validates_and_normalizes() {
        let i = input();
        i.validate().unwrap();
        let c = i.into_config("1".into());
        assert_eq!(c.name, "Test");
        assert_eq!(c.endpoint.as_deref(), Some("http://localhost:9000"));
        assert_eq!(c.region, None);

        let mut bad = input();
        bad.endpoint = Some("ftp://x".into());
        assert!(bad.validate().is_err());
    }

    #[test]
    fn persists_without_secrets() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("connections.json");
        let mut s = ConnectionStore::load(&file).unwrap();
        s.upsert(input().into_config("1".into())).unwrap();

        let raw = std::fs::read_to_string(&file).unwrap();
        assert!(
            !raw.contains("secret"),
            "secret must never be written to disk"
        );

        let s2 = ConnectionStore::load(&file).unwrap();
        assert_eq!(s2.all().len(), 1);
        assert_eq!(s2.get("1").unwrap().bucket, "bucket");
    }
}
