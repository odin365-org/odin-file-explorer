//! Tauri shell of ODIN File Explorer.
//!
//! This crate is a thin adapter: it wires `odin-core` into Tauri commands and
//! events. No file or S3 logic belongs here.

mod commands;
mod preview;
mod state;

use tauri::Manager;

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .register_asynchronous_uri_scheme_protocol(preview::SCHEME, |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move {
                responder.respond(preview::respond(&app, request).await);
            });
        })
        .setup(|app| {
            let state = state::AppState::init(app.handle())?;
            app.manage(state);
            show_window_fallback(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::fs::places,
            commands::fs::list_dir,
            commands::fs::cancel_listing,
            commands::fs::stat,
            commands::fs::create_dir,
            commands::fs::delete_entry,
            commands::connections::list_connections,
            commands::connections::add_connection,
            commands::connections::update_connection,
            commands::connections::remove_connection,
            commands::connections::test_connection,
            commands::transfers::enqueue_transfer,
            commands::transfers::cancel_transfer,
            commands::transfers::resolve_transfer,
            commands::transfers::list_transfers,
            commands::transfers::clear_finished_transfers,
            commands::system::system_locale,
            commands::system::open_local,
            commands::system::reveal_local,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ODIN File Explorer");
}

/// The window starts hidden and the frontend shows it after its first render, so it never
/// flashes white. If the frontend fails to start, show the window anyway after a moment.
fn show_window_fallback(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        if !window.is_visible().unwrap_or(true) {
            let _ = window.show();
        }
    });
}
