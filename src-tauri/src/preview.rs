//! The `preview:` URL scheme: file contents for the preview, from `odin_core::preview`.
//!
//! The web view builds URLs with `convertFileSrc("local/<path>" | "s3/<id>/<key>", "preview")`.
//! Only this app's web view can load them.

use odin_core::preview::{self, PreviewResponse};
use percent_encoding::percent_decode_str;
use tauri::http::{Method, Request, Response, header};
use tauri::{AppHandle, Manager, Runtime};

use crate::state::AppState;

pub const SCHEME: &str = "preview";

/// Header carrying the `ErrorCode` of a failed request, so the preview can explain it.
const ERROR_HEADER: &str = "x-odin-error";

pub async fn respond<R: Runtime>(
    app: &AppHandle<R>,
    request: Request<Vec<u8>>,
) -> Response<Vec<u8>> {
    if request.method() == Method::OPTIONS {
        // CORS preflight for `fetch` with a Range header from the app's own origin.
        return cors(Response::builder().status(204))
            .header(header::ACCESS_CONTROL_ALLOW_METHODS, "GET, HEAD")
            .header(header::ACCESS_CONTROL_ALLOW_HEADERS, "Range")
            .body(Vec::new())
            .unwrap_or_default();
    }
    let range = request
        .headers()
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok());
    let target = percent_decode_str(request.uri().path()).decode_utf8_lossy();
    let result = match preview::parse_target(&target) {
        Ok(target) => {
            let state = app.state::<AppState>();
            preview::serve(&state.storage, &target, range).await
        }
        Err(e) => Err(e),
    };
    match result {
        Ok(res) => ok(res, request.method() == Method::HEAD),
        Err(e) => {
            let code = serde_json::to_value(e.code())
                .ok()
                .and_then(|v| v.as_str().map(str::to_owned))
                .unwrap_or_default();
            cors(Response::builder().status(preview::error_status(e.code())))
                .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
                .header(ERROR_HEADER, code)
                .body(e.to_string().into_bytes())
                .unwrap_or_default()
        }
    }
}

fn ok(res: PreviewResponse, head: bool) -> Response<Vec<u8>> {
    let mut builder = cors(Response::builder().status(res.status))
        .header(header::CONTENT_TYPE, res.content_type)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, res.body.len());
    if let Some(range) = res.content_range {
        builder = builder.header(header::CONTENT_RANGE, range);
    }
    let body = if head { Vec::new() } else { res.body };
    builder.body(body).unwrap_or_default()
}

fn cors(builder: tauri::http::response::Builder) -> tauri::http::response::Builder {
    builder
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(
            header::ACCESS_CONTROL_EXPOSE_HEADERS,
            "Content-Range, Content-Length, Accept-Ranges, X-Odin-Error",
        )
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::CACHE_CONTROL, "no-cache")
}
