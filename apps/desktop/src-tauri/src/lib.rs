mod commands;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .invoke_handler(tauri::generate_handler![
            commands::open_devtools,
            commands::open_external_url,
            commands::index_folder,
            commands::open_note,
            commands::file_metadata,
            commands::folder_exists,
            commands::save_note,
            commands::create_note,
            commands::delete_note,
            commands::move_note,
            commands::move_folder,
            commands::copy_note,
            commands::rename_note,
            commands::create_folder,
            commands::rename_folder,
            commands::import_media,
            commands::trash_path,
            commands::delete_permanently,
            commands::git_status,
            commands::stage_paths,
            commands::unstage_paths,
            commands::discard_changes,
            commands::commit,
            commands::git_push_state,
            commands::git_push,
        ])
        .run(tauri::generate_context!())
        .expect("error while running chinuu");
}
