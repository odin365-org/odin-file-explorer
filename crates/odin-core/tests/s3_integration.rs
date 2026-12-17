//! Integration tests against a real S3-compatible server.
//!
//! Skipped unless `ODIN_TEST_S3_ENDPOINT` is set. CI runs them against
//! SeaweedFS in a service container. Locally, any disposable test bucket works,
//! for example SeaweedFS in Docker:
//!
//! ```sh
//! docker run -p 8333:8333 -e AWS_ACCESS_KEY_ID=odin -e AWS_SECRET_ACCESS_KEY=odin-secret \
//!   -e S3_BUCKET=odin-test chrislusf/seaweedfs
//! ODIN_TEST_S3_ENDPOINT=http://127.0.0.1:8333 cargo test -p odin-core --test s3_integration
//! ```

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use odin_core::backends::S3Storage;
use odin_core::{EntryKind, S3ConnectionInput, S3Provider, Storage, TransferCtl, list_sorted};
use tokio_util::sync::CancellationToken;

fn storage() -> Option<S3Storage> {
    let endpoint = std::env::var("ODIN_TEST_S3_ENDPOINT").ok()?;
    let env = |k: &str, d: &str| std::env::var(k).unwrap_or_else(|_| d.to_string());
    let input = S3ConnectionInput {
        name: "it".into(),
        provider: S3Provider::Other,
        endpoint: Some(endpoint),
        region: Some("us-east-1".into()),
        bucket: env("ODIN_TEST_S3_BUCKET", "odin-test"),
        // Each run works under its own prefix so parallel runs never collide.
        root: Some(format!("run-{}-{}", std::process::id(), uuid_like())),
        access_key_id: env("ODIN_TEST_S3_ACCESS_KEY", "odin"),
        secret_access_key: None,
        path_style: true,
    };
    let secret = env("ODIN_TEST_S3_SECRET_KEY", "odin-secret");
    Some(S3Storage::new(&input.into_config("it".into()), &secret).expect("client"))
}

/// Some S3-compatible servers update listings shortly after a write or delete.
/// Poll for up to 5 seconds instead of asserting on the first listing.
async fn eventually<F, Fut>(mut check: F) -> bool
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = bool>,
{
    for _ in 0..50 {
        if check().await {
            return true;
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    false
}

fn uuid_like() -> u128 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos()
}

#[tokio::test]
async fn upload_list_download_delete() {
    let Some(s3) = storage() else {
        eprintln!("ODIN_TEST_S3_ENDPOINT not set, skipping");
        return;
    };
    let tmp = tempfile::tempdir().unwrap();
    let src = tmp.path().join("hello.bin");
    // Larger than one 8 MiB chunk, so the multipart path is exercised.
    let body: Vec<u8> = (0..9 * 1024 * 1024 + 7).map(|i| (i % 251) as u8).collect();
    std::fs::write(&src, &body).unwrap();

    let dir = s3.create_dir("", "folder").await.unwrap();
    assert_eq!(dir, "folder/");
    let key = s3.child_path(&dir, "hello.bin");
    let sent = Arc::new(AtomicU64::new(0));
    let ctl = {
        let sent = sent.clone();
        TransferCtl::new(
            CancellationToken::new(),
            Arc::new(move |n| {
                sent.fetch_add(n, Ordering::Relaxed);
            }),
        )
    };
    s3.upload_from(&src, &key, &ctl).await.unwrap();
    assert_eq!(sent.load(Ordering::Relaxed), body.len() as u64);

    let root = list_sorted(&s3, "").await.unwrap();
    assert!(
        root.iter()
            .any(|e| e.name == "folder" && e.kind == EntryKind::Dir)
    );

    let items = list_sorted(&s3, &dir).await.unwrap();
    assert_eq!(items.len(), 1);
    assert_eq!(items[0].size, Some(body.len() as u64));
    assert_eq!(
        s3.stat(&key).await.unwrap().unwrap().size,
        Some(body.len() as u64)
    );
    assert!(s3.stat("folder/missing").await.unwrap().is_none());

    // Previews read byte ranges, across the 8 MiB part boundary and past the end.
    let start = 8 * 1024 * 1024 - 3;
    let part = s3.read_range(&key, start, 10).await.unwrap();
    assert_eq!(part, body[start as usize..start as usize + 10]);
    let tail = s3
        .read_range(&key, body.len() as u64 - 4, 100)
        .await
        .unwrap();
    assert_eq!(tail, body[body.len() - 4..]);
    let past = s3.read_range(&key, body.len() as u64, 10).await.unwrap();
    assert!(past.is_empty());

    let out = tmp.path().join("out.bin");
    s3.download_to(&key, &out, &TransferCtl::noop())
        .await
        .unwrap();
    assert_eq!(std::fs::read(&out).unwrap(), body);

    s3.delete(&dir).await.unwrap();
    assert!(
        s3.stat(&key).await.unwrap().is_none(),
        "object is gone immediately"
    );
    let folder_gone = eventually(|| async {
        list_sorted(&s3, "")
            .await
            .unwrap()
            .iter()
            .all(|e| e.name != "folder")
    })
    .await;
    assert!(folder_gone, "deleted folder still listed after 5 s");
    s3.check().await.unwrap();
}

#[tokio::test]
async fn cancelled_upload_leaves_nothing_behind() {
    let Some(s3) = storage() else { return };
    let tmp = tempfile::tempdir().unwrap();
    let src = tmp.path().join("big.bin");
    std::fs::write(&src, vec![1u8; 20 * 1024 * 1024]).unwrap();
    let cancel = CancellationToken::new();
    let ctl = {
        let cancel = cancel.clone();
        TransferCtl::new(
            CancellationToken::clone(&cancel),
            Arc::new(move |_| cancel.cancel()),
        )
    };
    let err = s3.upload_from(&src, "big.bin", &ctl).await.unwrap_err();
    assert!(matches!(err, odin_core::CoreError::Cancelled));
    assert!(s3.stat("big.bin").await.unwrap().is_none());
}
