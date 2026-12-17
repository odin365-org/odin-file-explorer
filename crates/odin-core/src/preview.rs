//! File contents for previews, served in byte ranges.
//!
//! The desktop shell exposes [`serve`] as a URL scheme, so images, video, audio
//! and PDFs load straight into the web view from local disk or S3 alike. Players
//! and the PDF viewer ask for the bytes they need, so a large file is never read
//! whole and S3 credentials never leave the core.

use crate::{CoreError, EntryKind, ErrorCode, Result, SourceRef, StorageManager};

/// Largest piece served for one ranged request. Players ask for the next piece when they need it.
pub const RANGE_CHUNK: u64 = 4 * 1024 * 1024;

/// Largest file served whole to a request without a `Range` header (images).
pub const WHOLE_LIMIT: u64 = 64 * 1024 * 1024;

/// The file a preview URL points at.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PreviewTarget {
    pub source: SourceRef,
    pub path: String,
}

/// Parse the decoded target of a preview URL: `local/<absolute path>` or
/// `s3/<connection id>/<object key>`.
pub fn parse_target(target: &str) -> Result<PreviewTarget> {
    let invalid = || CoreError::InvalidInput(format!("not a preview target: {target}"));
    let (kind, rest) = target
        .trim_start_matches('/')
        .split_once('/')
        .ok_or_else(invalid)?;
    let (source, path) = match kind {
        "local" => (SourceRef::Local, rest),
        "s3" => {
            let (id, key) = rest.split_once('/').ok_or_else(invalid)?;
            let source = SourceRef::S3 {
                connection_id: id.to_string(),
            };
            (source, key)
        }
        _ => return Err(invalid()),
    };
    if path.is_empty() || id_is_empty(&source) {
        return Err(invalid());
    }
    Ok(PreviewTarget {
        source,
        path: path.to_string(),
    })
}

fn id_is_empty(source: &SourceRef) -> bool {
    matches!(source, SourceRef::S3 { connection_id } if connection_id.is_empty())
}

/// One byte range from an HTTP `Range` header.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ByteRange {
    /// `bytes=500-`
    From(u64),
    /// `bytes=0-499`, both ends inclusive.
    FromTo(u64, u64),
    /// `bytes=-500`, the last 500 bytes.
    Last(u64),
}

/// Parse a `Range` header. Only byte ranges are understood; of a list, the
/// first range is served. An invalid header is ignored, as HTTP allows.
pub fn parse_range(header: &str) -> Option<ByteRange> {
    let spec = header.trim().strip_prefix("bytes=")?;
    let first = spec.split(',').next()?.trim();
    let (start, end) = first.split_once('-')?;
    let (start, end) = (start.trim(), end.trim());
    match (start.is_empty(), end.is_empty()) {
        (false, true) => start.parse().ok().map(ByteRange::From),
        (false, false) => {
            let (s, e) = (start.parse().ok()?, end.parse().ok()?);
            (s <= e).then_some(ByteRange::FromTo(s, e))
        }
        (true, false) => end.parse().ok().map(ByteRange::Last),
        (true, true) => None,
    }
}

/// The inclusive byte span to send for `range` of a file of `size` bytes,
/// at most [`RANGE_CHUNK`] long. `None` if the range lies outside the file.
pub fn resolve_range(range: ByteRange, size: u64) -> Option<(u64, u64)> {
    let (start, end) = match range {
        ByteRange::From(s) => (s, size.checked_sub(1)?),
        ByteRange::FromTo(s, e) => (s, e.min(size.checked_sub(1)?)),
        ByteRange::Last(n) if n > 0 => (size.saturating_sub(n), size.checked_sub(1)?),
        ByteRange::Last(_) => return None,
    };
    if start > end {
        return None;
    }
    Some((start, end.min(start + RANGE_CHUNK - 1)))
}

/// What to answer a preview request with.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PreviewResponse {
    /// HTTP status: 200 whole file, 206 a range, 413 too large to send whole,
    /// 416 range outside the file.
    pub status: u16,
    pub content_type: &'static str,
    /// `Content-Range` value for 206 and 416.
    pub content_range: Option<String>,
    pub body: Vec<u8>,
}

/// Read the bytes a preview request asks for.
pub async fn serve(
    manager: &StorageManager,
    target: &PreviewTarget,
    range: Option<&str>,
) -> Result<PreviewResponse> {
    let entry = manager
        .stat(&target.source, &target.path)
        .await?
        .filter(|e| e.kind == EntryKind::File)
        .ok_or_else(|| CoreError::NotFound(target.path.clone()))?;
    let size = entry.size.unwrap_or(0);
    let content_type = content_type(&entry.name);
    let respond = |status, content_range, body| PreviewResponse {
        status,
        content_type,
        content_range,
        body,
    };

    let Some(range) = range.and_then(parse_range) else {
        if size > WHOLE_LIMIT {
            return Ok(respond(413, None, Vec::new()));
        }
        let body = manager
            .read_range(&target.source, &target.path, 0, size)
            .await?;
        return Ok(respond(200, None, body));
    };
    let Some((start, end)) = resolve_range(range, size) else {
        return Ok(respond(416, Some(format!("bytes */{size}")), Vec::new()));
    };
    let body = manager
        .read_range(&target.source, &target.path, start, end - start + 1)
        .await?;
    // The file may have shrunk since `stat`; describe what was actually read.
    let last = start + (body.len() as u64).max(1) - 1;
    Ok(respond(
        206,
        Some(format!("bytes {start}-{last}/{size}")),
        body,
    ))
}

/// HTTP status for an error while serving a preview.
pub fn error_status(code: ErrorCode) -> u16 {
    match code {
        ErrorCode::NotFound => 404,
        ErrorCode::PermissionDenied => 403,
        ErrorCode::InvalidInput => 400,
        ErrorCode::Network | ErrorCode::Config | ErrorCode::Secret => 502,
        _ => 500,
    }
}

/// MIME type for the formats the preview shows inline; everything else is
/// sent as opaque bytes (text is decoded by the preview itself).
pub fn content_type(name: &str) -> &'static str {
    let ext = name
        .rsplit_once('.')
        .map(|(_, e)| e.to_ascii_lowercase())
        .unwrap_or_default();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "heic" => "image/heic",
        "heif" => "image/heif",
        "tif" | "tiff" => "image/tiff",
        "mp4" | "m4v" => "video/mp4",
        "mov" => "video/quicktime",
        "webm" => "video/webm",
        "mkv" => "video/x-matroska",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "flac" => "audio/flac",
        "aac" => "audio/aac",
        "m4a" => "audio/mp4",
        "ogg" | "opus" => "audio/ogg",
        "pdf" => "application/pdf",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::{ConnectionStore, MemorySecretStore};

    #[test]
    fn parses_targets() {
        assert_eq!(
            parse_target("local//home/ana/Slike/more.jpg").unwrap(),
            PreviewTarget {
                source: SourceRef::Local,
                path: "/home/ana/Slike/more.jpg".into()
            }
        );
        assert_eq!(
            parse_target(r"local/C:\Users\Ana\more.jpg").unwrap().path,
            r"C:\Users\Ana\more.jpg"
        );
        let t = parse_target("/s3/abc-123/Računovodstvo/2026/izvod.pdf").unwrap();
        assert_eq!(
            t.source,
            SourceRef::S3 {
                connection_id: "abc-123".into()
            }
        );
        assert_eq!(t.path, "Računovodstvo/2026/izvod.pdf");
        for bad in [
            "", "local", "local/", "s3/abc", "s3//key", "s3/abc/", "ftp/x/y",
        ] {
            assert!(parse_target(bad).is_err(), "{bad:?} should be rejected");
        }
    }

    #[test]
    fn parses_ranges() {
        assert_eq!(parse_range("bytes=0-"), Some(ByteRange::From(0)));
        assert_eq!(parse_range("bytes=10-19"), Some(ByteRange::FromTo(10, 19)));
        assert_eq!(parse_range("bytes=-500"), Some(ByteRange::Last(500)));
        assert_eq!(parse_range("bytes=5-9, 20-"), Some(ByteRange::FromTo(5, 9)));
        for bad in [
            "",
            "bytes=",
            "bytes=-",
            "bytes=9-5",
            "items=0-1",
            "bytes=a-b",
        ] {
            assert_eq!(parse_range(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn resolves_ranges_within_the_file_and_chunk() {
        assert_eq!(resolve_range(ByteRange::From(0), 10), Some((0, 9)));
        assert_eq!(resolve_range(ByteRange::FromTo(2, 100), 10), Some((2, 9)));
        assert_eq!(resolve_range(ByteRange::Last(3), 10), Some((7, 9)));
        assert_eq!(resolve_range(ByteRange::Last(30), 10), Some((0, 9)));
        assert_eq!(resolve_range(ByteRange::From(10), 10), None);
        assert_eq!(resolve_range(ByteRange::From(0), 0), None);
        assert_eq!(resolve_range(ByteRange::Last(0), 10), None);
        let big = 10 * RANGE_CHUNK;
        assert_eq!(
            resolve_range(ByteRange::From(5), big),
            Some((5, 5 + RANGE_CHUNK - 1))
        );
    }

    #[test]
    fn knows_content_types() {
        assert_eq!(content_type("Ljeto.JPG"), "image/jpeg");
        assert_eq!(content_type("izvod.pdf"), "application/pdf");
        assert_eq!(content_type("snimak.mov"), "video/quicktime");
        assert_eq!(content_type("README"), "application/octet-stream");
        assert_eq!(content_type("main.rs"), "application/octet-stream");
    }

    fn manager() -> (tempfile::TempDir, StorageManager) {
        let dir = tempfile::tempdir().unwrap();
        let store = ConnectionStore::load(dir.path().join("c.json")).unwrap();
        let manager = StorageManager::new(store, Arc::new(MemorySecretStore::default()));
        (dir, manager)
    }

    fn local(path: &std::path::Path) -> PreviewTarget {
        PreviewTarget {
            source: SourceRef::Local,
            path: path.display().to_string(),
        }
    }

    #[tokio::test]
    async fn serves_whole_files_and_ranges() {
        let (dir, manager) = manager();
        let file = dir.path().join("napomena.txt");
        std::fs::write(&file, b"0123456789").unwrap();
        let target = local(&file);

        let whole = serve(&manager, &target, None).await.unwrap();
        assert_eq!(
            (whole.status, whole.body.as_slice()),
            (200, &b"0123456789"[..])
        );
        assert_eq!(whole.content_type, "application/octet-stream");

        let part = serve(&manager, &target, Some("bytes=2-4")).await.unwrap();
        assert_eq!(part.status, 206);
        assert_eq!(part.body, b"234");
        assert_eq!(part.content_range.as_deref(), Some("bytes 2-4/10"));

        let tail = serve(&manager, &target, Some("bytes=-3")).await.unwrap();
        assert_eq!(tail.body, b"789");

        let outside = serve(&manager, &target, Some("bytes=10-")).await.unwrap();
        assert_eq!(outside.status, 416);
        assert_eq!(outside.content_range.as_deref(), Some("bytes */10"));

        // An invalid header is ignored: the whole file comes back.
        let ignored = serve(&manager, &target, Some("lines=1-2")).await.unwrap();
        assert_eq!(ignored.status, 200);
    }

    #[tokio::test]
    async fn refuses_folders_and_missing_files() {
        let (dir, manager) = manager();
        let err = serve(&manager, &local(dir.path()), None).await.unwrap_err();
        assert_eq!(err.code(), ErrorCode::NotFound);
        let missing = local(&dir.path().join("nema.png"));
        let err = serve(&manager, &missing, None).await.unwrap_err();
        assert_eq!(error_status(err.code()), 404);
    }

    #[tokio::test]
    async fn large_files_are_only_sent_in_ranges() {
        let (dir, manager) = manager();
        let file = dir.path().join("velik.mp4");
        std::fs::File::create(&file)
            .unwrap()
            .set_len(WHOLE_LIMIT + 1)
            .unwrap();
        let target = local(&file);
        let whole = serve(&manager, &target, None).await.unwrap();
        assert_eq!((whole.status, whole.body.len()), (413, 0));
        let first = serve(&manager, &target, Some("bytes=0-")).await.unwrap();
        assert_eq!(first.status, 206);
        assert_eq!(first.body.len() as u64, RANGE_CHUNK);
        assert_eq!(first.content_type, "video/mp4");
        assert_eq!(
            first.content_range,
            Some(format!("bytes 0-{}/{}", RANGE_CHUNK - 1, WHOLE_LIMIT + 1))
        );
    }
}
