use odin_core::{S3ConnectionConfig, S3ConnectionInput};

use super::CmdResult;
use crate::state::AppState;

#[tauri::command]
pub async fn list_connections(
    state: tauri::State<'_, AppState>,
) -> CmdResult<Vec<S3ConnectionConfig>> {
    Ok(state.storage.list_connections().await)
}

#[tauri::command]
pub async fn add_connection(
    state: tauri::State<'_, AppState>,
    input: S3ConnectionInput,
) -> CmdResult<S3ConnectionConfig> {
    state.storage.add_connection(input).await
}

#[tauri::command]
pub async fn update_connection(
    state: tauri::State<'_, AppState>,
    id: String,
    input: S3ConnectionInput,
) -> CmdResult<S3ConnectionConfig> {
    state.storage.update_connection(&id, input).await
}

#[tauri::command]
pub async fn remove_connection(state: tauri::State<'_, AppState>, id: String) -> CmdResult<()> {
    state.storage.remove_connection(&id).await
}

/// Check the input against the server without saving. `id` reuses a stored secret.
#[tauri::command]
pub async fn test_connection(
    state: tauri::State<'_, AppState>,
    input: S3ConnectionInput,
    id: Option<String>,
) -> CmdResult<()> {
    state.storage.test_connection(input, id.as_deref()).await
}
