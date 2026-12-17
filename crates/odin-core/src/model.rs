use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "lowercase")]
pub enum EntryKind {
    File,
    Dir,
}

/// One item in a directory listing, independent of the backend.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    /// Backend-specific path that can be passed back to the same source.
    pub path: String,
    pub kind: EntryKind,
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub size: Option<u64>,
    /// Last modification as milliseconds since the Unix epoch.
    #[cfg_attr(feature = "ts", ts(type = "number | null"))]
    pub modified_ms: Option<i64>,
    /// Dotfiles everywhere, plus the hidden attribute/flag on Windows and macOS.
    pub hidden: bool,
}

/// Which storage a path belongs to.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum SourceRef {
    /// The local filesystem. Paths are absolute OS paths.
    Local,
    /// A saved S3 connection. Paths are object keys / prefixes (`dir/sub/`).
    S3 {
        #[serde(rename = "connectionId")]
        connection_id: String,
    },
}

/// A path inside a source.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Location {
    pub source: SourceRef,
    pub path: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "camelCase")]
pub enum PlaceKind {
    Home,
    Desktop,
    Documents,
    Downloads,
    Pictures,
    Drive,
}

/// A quick-access entry in the sidebar (home folder, drives, ...).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export))]
pub struct Place {
    pub kind: PlaceKind,
    pub label: String,
    pub path: String,
}

/// Convert a timestamp to milliseconds since the Unix epoch (negative before 1970).
pub(crate) fn epoch_ms(t: std::time::SystemTime) -> Option<i64> {
    match t.duration_since(std::time::UNIX_EPOCH) {
        Ok(d) => i64::try_from(d.as_millis()).ok(),
        Err(e) => i64::try_from(e.duration().as_millis()).ok().map(|ms| -ms),
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, UNIX_EPOCH};

    #[test]
    fn epoch_ms_handles_both_sides_of_1970() {
        assert_eq!(
            super::epoch_ms(UNIX_EPOCH + Duration::from_millis(1500)),
            Some(1500)
        );
        assert_eq!(
            super::epoch_ms(UNIX_EPOCH - Duration::from_millis(20)),
            Some(-20)
        );
    }
}
