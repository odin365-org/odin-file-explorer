//! Tauri commands. Each function only translates between IPC and `odin-core`.

pub mod connections;
pub mod fs;
pub mod system;
pub mod transfers;

/// Result type for commands; `CoreError` serializes to `{ code, message }`.
pub type CmdResult<T> = Result<T, odin_core::CoreError>;
