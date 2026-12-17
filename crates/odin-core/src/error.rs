use serde::{Deserialize, Serialize};

/// Stable, machine-readable error codes.
///
/// The frontend maps these to translated messages, so the set must stay
/// backwards compatible: add new variants, never rename existing ones.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    NotFound,
    PermissionDenied,
    AlreadyExists,
    InvalidInput,
    Network,
    Config,
    Secret,
    Unsupported,
    Cancelled,
    Io,
    Other,
}

/// The serializable shape of an error as it crosses the IPC boundary.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct ErrorInfo {
    pub code: ErrorCode,
    /// Technical detail for logs and "show details"; the UI shows a translated text per `code`.
    pub message: String,
}

#[derive(Debug, thiserror::Error)]
pub enum CoreError {
    #[error("not found: {0}")]
    NotFound(String),
    #[error("permission denied: {0}")]
    PermissionDenied(String),
    #[error("already exists: {0}")]
    AlreadyExists(String),
    #[error("invalid input: {0}")]
    InvalidInput(String),
    #[error("network error: {0}")]
    Network(String),
    #[error("configuration error: {0}")]
    Config(String),
    #[error("secret store error: {0}")]
    Secret(String),
    #[error("unsupported operation: {0}")]
    Unsupported(String),
    #[error("cancelled")]
    Cancelled,
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Other(String),
}

impl CoreError {
    pub fn code(&self) -> ErrorCode {
        match self {
            CoreError::NotFound(_) => ErrorCode::NotFound,
            CoreError::PermissionDenied(_) => ErrorCode::PermissionDenied,
            CoreError::AlreadyExists(_) => ErrorCode::AlreadyExists,
            CoreError::InvalidInput(_) => ErrorCode::InvalidInput,
            CoreError::Network(_) => ErrorCode::Network,
            CoreError::Config(_) => ErrorCode::Config,
            CoreError::Secret(_) => ErrorCode::Secret,
            CoreError::Unsupported(_) => ErrorCode::Unsupported,
            CoreError::Cancelled => ErrorCode::Cancelled,
            CoreError::Io(e) => match e.kind() {
                std::io::ErrorKind::NotFound => ErrorCode::NotFound,
                std::io::ErrorKind::PermissionDenied => ErrorCode::PermissionDenied,
                std::io::ErrorKind::AlreadyExists => ErrorCode::AlreadyExists,
                _ => ErrorCode::Io,
            },
            CoreError::Other(_) => ErrorCode::Other,
        }
    }

    pub fn info(&self) -> ErrorInfo {
        ErrorInfo {
            code: self.code(),
            message: self.to_string(),
        }
    }
}

impl From<opendal::Error> for CoreError {
    fn from(e: opendal::Error) -> Self {
        use opendal::ErrorKind as K;
        let msg = e.to_string();
        match e.kind() {
            K::NotFound => CoreError::NotFound(msg),
            K::PermissionDenied => CoreError::PermissionDenied(msg),
            K::AlreadyExists | K::ConditionNotMatch => CoreError::AlreadyExists(msg),
            K::ConfigInvalid => CoreError::Config(msg),
            K::Unsupported => CoreError::Unsupported(msg),
            _ if e.is_temporary() => CoreError::Network(msg),
            _ => CoreError::Other(msg),
        }
    }
}

impl From<serde_json::Error> for CoreError {
    fn from(e: serde_json::Error) -> Self {
        CoreError::Config(e.to_string())
    }
}

impl Serialize for CoreError {
    fn serialize<S: serde::Serializer>(&self, s: S) -> std::result::Result<S::Ok, S::Error> {
        self.info().serialize(s)
    }
}

pub type Result<T, E = CoreError> = std::result::Result<T, E>;
