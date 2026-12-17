use std::collections::HashMap;
use std::sync::Mutex;

use crate::{CoreError, Result};

/// Where secret access keys are kept. The production implementation is the
/// OS keychain; tests use [`MemorySecretStore`].
pub trait SecretStore: Send + Sync {
    fn get(&self, id: &str) -> Result<Option<String>>;
    fn set(&self, id: &str, secret: &str) -> Result<()>;
    fn delete(&self, id: &str) -> Result<()>;
}

/// In-memory store for tests and for platforms without a keychain.
#[derive(Debug, Default)]
pub struct MemorySecretStore(Mutex<HashMap<String, String>>);

impl SecretStore for MemorySecretStore {
    fn get(&self, id: &str) -> Result<Option<String>> {
        Ok(self.0.lock().map_err(poisoned)?.get(id).cloned())
    }
    fn set(&self, id: &str, secret: &str) -> Result<()> {
        self.0
            .lock()
            .map_err(poisoned)?
            .insert(id.into(), secret.into());
        Ok(())
    }
    fn delete(&self, id: &str) -> Result<()> {
        self.0.lock().map_err(poisoned)?.remove(id);
        Ok(())
    }
}

fn poisoned<T>(_: T) -> CoreError {
    CoreError::Secret("secret store lock poisoned".into())
}

#[cfg(feature = "keyring")]
pub use os::KeyringSecretStore;

#[cfg(feature = "keyring")]
mod os {
    use super::*;

    /// OS keychain: macOS Keychain, Windows Credential Manager, Secret Service (Linux).
    #[derive(Debug, Clone)]
    pub struct KeyringSecretStore {
        service: String,
    }

    impl KeyringSecretStore {
        pub fn new(service: impl Into<String>) -> Self {
            Self {
                service: service.into(),
            }
        }

        fn entry(&self, id: &str) -> Result<keyring::Entry> {
            keyring::Entry::new(&self.service, id).map_err(|e| CoreError::Secret(e.to_string()))
        }
    }

    impl SecretStore for KeyringSecretStore {
        fn get(&self, id: &str) -> Result<Option<String>> {
            match self.entry(id)?.get_password() {
                Ok(s) => Ok(Some(s)),
                Err(keyring::Error::NoEntry) => Ok(None),
                Err(e) => Err(CoreError::Secret(e.to_string())),
            }
        }
        fn set(&self, id: &str, secret: &str) -> Result<()> {
            self.entry(id)?
                .set_password(secret)
                .map_err(|e| CoreError::Secret(e.to_string()))
        }
        fn delete(&self, id: &str) -> Result<()> {
            match self.entry(id)?.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(e) => Err(CoreError::Secret(e.to_string())),
            }
        }
    }
}
