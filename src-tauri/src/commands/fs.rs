use futures::StreamExt;
use odin_core::backends::LocalStorage;
use odin_core::{CoreError, FileEntry, Place, SourceRef};
use tauri::Manager;
use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

use super::CmdResult;
use crate::state::AppState;

#[tauri::command]
pub fn places(app: tauri::AppHandle) -> Vec<Place> {
    LocalStorage::places(app.path().home_dir().ok())
}

/// Stream a directory listing to the UI in batches over `on_batch`.
///
/// Resolves when the listing is complete. `request_id` lets the UI stop a
/// listing it no longer needs with [`cancel_listing`].
#[tauri::command]
pub async fn list_dir(
    state: tauri::State<'_, AppState>,
    request_id: String,
    source: SourceRef,
    path: String,
    on_batch: Channel<Vec<FileEntry>>,
) -> CmdResult<()> {
    let token = CancellationToken::new();
    state
        .listings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .insert(request_id.clone(), token.clone());

    let result = async {
        let mut stream = state.storage.list(&source, &path).await?;
        loop {
            let batch = tokio::select! {
                b = stream.next() => b,
                _ = token.cancelled() => return Err(CoreError::Cancelled),
            };
            match batch {
                Some(batch) => on_batch
                    .send(batch?)
                    .map_err(|e| CoreError::Other(format!("channel closed: {e}")))?,
                None => return Ok(()),
            }
        }
    }
    .await;

    state
        .listings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .remove(&request_id);
    result
}

#[tauri::command]
pub fn cancel_listing(state: tauri::State<'_, AppState>, request_id: String) {
    if let Some(t) = state
        .listings
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .remove(&request_id)
    {
        t.cancel();
    }
}

#[tauri::command]
pub async fn stat(
    state: tauri::State<'_, AppState>,
    source: SourceRef,
    path: String,
) -> CmdResult<Option<FileEntry>> {
    state.storage.stat(&source, &path).await
}

#[tauri::command]
pub async fn create_dir(
    state: tauri::State<'_, AppState>,
    source: SourceRef,
    parent: String,
    name: String,
) -> CmdResult<String> {
    state.storage.create_dir(&source, &parent, &name).await
}

/// Local items go to the system trash; S3 objects are deleted permanently.
#[tauri::command]
pub async fn delete_entry(
    state: tauri::State<'_, AppState>,
    source: SourceRef,
    path: String,
) -> CmdResult<()> {
    state.storage.delete(&source, &path).await
}
