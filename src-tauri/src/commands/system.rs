/// BCP-47 locale of the operating system, e.g. `bs-BA` or `en-US`.
#[tauri::command]
pub fn system_locale() -> Option<String> {
    sys_locale::get_locale()
}

/// Open a local file or folder with the system's default application.
#[tauri::command]
pub fn open_local(app: tauri::AppHandle, path: String) -> Result<(), odin_core::CoreError> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| odin_core::CoreError::Other(e.to_string()))
}

/// Show a local item in Finder / Explorer / the file manager.
#[tauri::command]
pub fn reveal_local(app: tauri::AppHandle, path: String) -> Result<(), odin_core::CoreError> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|e| odin_core::CoreError::Other(e.to_string()))
}
