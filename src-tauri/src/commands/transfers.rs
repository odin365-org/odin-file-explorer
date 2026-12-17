use odin_core::{ConflictPolicy, TransferInfo, TransferRequest};

use super::CmdResult;
use crate::state::AppState;

#[tauri::command]
pub async fn enqueue_transfer(
    state: tauri::State<'_, AppState>,
    request: TransferRequest,
) -> CmdResult<TransferInfo> {
    state.transfers.enqueue(request).await
}

#[tauri::command]
pub fn cancel_transfer(state: tauri::State<'_, AppState>, id: String) -> CmdResult<()> {
    state.transfers.cancel(&id)
}

#[tauri::command]
pub fn resolve_transfer(
    state: tauri::State<'_, AppState>,
    id: String,
    policy: ConflictPolicy,
) -> CmdResult<()> {
    state.transfers.resolve(&id, policy)
}

#[tauri::command]
pub fn list_transfers(state: tauri::State<'_, AppState>) -> Vec<TransferInfo> {
    state.transfers.list()
}

#[tauri::command]
pub fn clear_finished_transfers(state: tauri::State<'_, AppState>) {
    state.transfers.clear_finished();
}
