mod commands;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::index_folder,
            commands::open_note,
            commands::save_note,
            commands::create_note,
            commands::delete_note,
            commands::move_note,
            commands::copy_note,
        ])
        .run(tauri::generate_context!())
        .expect("error while running chinuu");
}
