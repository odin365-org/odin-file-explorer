use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use odin_core::secrets::KeyringSecretStore;
use odin_core::{ConnectionStore, StorageManager, TransferInfo, TransferObserver, TransferQueue};
use tauri::{AppHandle, Emitter, Manager};
use tokio_util::sync::CancellationToken;

/// Event carrying a [`TransferInfo`] whenever a transfer changes.
pub const TRANSFER_EVENT: &str = "transfer://update";

/// Parallel transfers. Each S3 transfer additionally uploads 4 parts at once.
const TRANSFER_CONCURRENCY: usize = 3;

pub struct AppState {
    pub storage: Arc<StorageManager>,
    pub transfers: Arc<TransferQueue>,
    /// Running directory listings, so a superseded one can be stopped.
    pub listings: Mutex<HashMap<String, CancellationToken>>,
}

struct EventObserver(AppHandle);

impl TransferObserver for EventObserver {
    fn update(&self, info: &TransferInfo) {
        if let Err(e) = self.0.emit(TRANSFER_EVENT, info) {
            tracing::warn!("failed to emit transfer update: {e}");
        }
    }
}

impl AppState {
    pub fn init(app: &AppHandle) -> Result<Self, Box<dyn std::error::Error>> {
        let config_dir = app.path().app_config_dir()?;
        let connections = ConnectionStore::load(config_dir.join("connections.json"))?;
        // Secrets are stored under the app identifier, e.g. "net.odin365.fileexplorer".
        let secrets = Arc::new(KeyringSecretStore::new(app.config().identifier.clone()));
        let storage = Arc::new(StorageManager::new(connections, secrets));
        let transfers = TransferQueue::new(
            storage.clone(),
            Arc::new(EventObserver(app.clone())),
            TRANSFER_CONCURRENCY,
        );
        Ok(Self {
            storage,
            transfers,
            listings: Mutex::new(HashMap::new()),
        })
    }
}
