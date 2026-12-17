//! Path helpers shared by backends and the transfer queue.

/// Normalise an S3 prefix: no leading slash, exactly one trailing slash, `""` for root.
pub fn normalize_prefix(p: &str) -> String {
    let t = p.trim().trim_matches('/');
    if t.is_empty() {
        String::new()
    } else {
        format!("{t}/")
    }
}

/// Join an S3 directory prefix and a child name.
pub fn join_key(prefix: &str, name: &str) -> String {
    format!("{}{}", normalize_prefix(prefix), name.trim_matches('/'))
}

/// Last component of an S3 key (`a/b/` -> `b`, `a/c.txt` -> `c.txt`).
pub fn key_name(key: &str) -> String {
    key.trim_end_matches('/')
        .rsplit('/')
        .next()
        .unwrap_or_default()
        .to_string()
}

/// Reject names that would escape a directory or produce odd keys.
pub fn validate_name(name: &str) -> crate::Result<()> {
    if name.trim().is_empty() || name == "." || name == ".." || name.contains(['/', '\\', '\0']) {
        return Err(crate::CoreError::InvalidInput(format!(
            "invalid name: {name:?}"
        )));
    }
    Ok(())
}

const DOUBLE_EXTENSIONS: [&str; 5] = [".tar.gz", ".tar.bz2", ".tar.xz", ".tar.zst", ".tar.lz4"];

/// Name for the n-th "keep both" copy: `report.pdf` -> `report (1).pdf`.
pub fn numbered_name(name: &str, n: u32) -> String {
    let lower = name.to_lowercase();
    let split = DOUBLE_EXTENSIONS
        .iter()
        .find(|ext| lower.ends_with(*ext) && lower.len() > ext.len())
        .map(|ext| name.len() - ext.len())
        .or_else(|| name.rfind('.').filter(|&i| i > 0));
    match split {
        Some(i) => format!("{} ({n}){}", &name[..i], &name[i..]),
        None => format!("{name} ({n})"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prefixes() {
        assert_eq!(normalize_prefix(""), "");
        assert_eq!(normalize_prefix("/"), "");
        assert_eq!(normalize_prefix("a"), "a/");
        assert_eq!(normalize_prefix("/a/b/"), "a/b/");
        assert_eq!(join_key("a", "f.txt"), "a/f.txt");
        assert_eq!(join_key("", "f.txt"), "f.txt");
        assert_eq!(key_name("a/b/"), "b");
        assert_eq!(key_name("a/c.txt"), "c.txt");
    }

    #[test]
    fn names() {
        assert!(validate_name("ok.txt").is_ok());
        for bad in ["", " ", ".", "..", "a/b", "a\\b"] {
            assert!(validate_name(bad).is_err(), "{bad:?} must be rejected");
        }
    }

    #[test]
    fn numbered() {
        assert_eq!(numbered_name("report.pdf", 1), "report (1).pdf");
        assert_eq!(numbered_name("backup.tar.gz", 2), "backup (2).tar.gz");
        assert_eq!(numbered_name(".env", 1), ".env (1)");
        assert_eq!(numbered_name("README", 3), "README (3)");
    }
}
