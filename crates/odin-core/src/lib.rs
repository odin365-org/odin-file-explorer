//! # odin-core
//!
//! UI-agnostic core of ODIN File Explorer.
//!
//! Everything that is *logic* lives here: the [`Storage`] abstraction with its
//! local-filesystem and S3-compatible backends, connection profiles, secret
//! handling, the [`StorageManager`] facade and the [`TransferQueue`].
//!
//! This crate must never depend on Tauri or any UI code. The desktop shell
//! (`src-tauri`) is a thin adapter that exposes these APIs as commands, and a
//! future mobile or CLI front end can reuse them unchanged.

pub mod backends;
pub mod connections;
pub mod error;
pub mod manager;
pub mod model;
pub mod path;
pub mod preview;
pub mod secrets;
pub mod storage;
pub mod transfers;

pub use connections::{ConnectionStore, S3ConnectionConfig, S3ConnectionInput, S3Provider};
pub use error::{CoreError, ErrorCode, ErrorInfo, Result};
pub use manager::StorageManager;
pub use model::{EntryKind, FileEntry, Location, Place, PlaceKind, SourceRef};
pub use secrets::{MemorySecretStore, SecretStore};
pub use storage::{EntryStream, Storage, TransferCtl, list_sorted, sort_entries};
pub use transfers::{
    ConflictPolicy, TransferInfo, TransferKind, TransferObserver, TransferQueue, TransferRequest,
    TransferState,
};
