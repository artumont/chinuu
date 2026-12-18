use chinuu_core::fileio::{errors::ChinuuFileIoError, indexer, manager, reader, types, writer};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChinuuErrorDto {
    pub kind: String,
    pub message: String,
}

impl From<ChinuuFileIoError> for ChinuuErrorDto {
    fn from(err: ChinuuFileIoError) -> Self {
        Self {
            kind: err.to_str().to_string(),
            message: err.to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteContent {
    pub file: types::File,
    pub content: String,
}

#[tauri::command]
pub fn index_folder(root: String) -> Result<types::FsIndex, ChinuuErrorDto> {
    indexer::index(root).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn open_note(path: String) -> Result<NoteContent, ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    let content = reader::read_string(&file)?;
    Ok(NoteContent { file, content })
}

#[tauri::command]
pub fn save_note(path: String, content: String) -> Result<types::File, ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    writer::write_string(&file, content).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn create_note(dir: String, filename: String) -> Result<types::File, ChinuuErrorDto> {
    writer::create_file(dir, filename).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn delete_note(path: String) -> Result<(), ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    manager::delete_file(&file).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn move_note(path: String, dest_dir: String) -> Result<types::File, ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    manager::move_file(&file, dest_dir).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn copy_note(path: String, dest_dir: String) -> Result<types::File, ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    manager::copy_file(&file, dest_dir).map_err(ChinuuErrorDto::from)
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use chinuu_core::fileio::types::FsNode;

    fn path_string(path: &std::path::Path) -> String {
        path.to_string_lossy().into_owned()
    }

    #[test]
    fn index_folder_returns_flat_index() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "hello").unwrap();

        let index = index_folder(path_string(dir.path())).unwrap();

        assert_eq!(index.root_path, fs::canonicalize(dir.path()).unwrap());
        let file = index
            .flat_index
            .values()
            .find_map(|node| match node {
                FsNode::File(file) if file.name == "note.md" => Some(file),
                _ => None,
            })
            .expect("note.md in flat index");
        assert_eq!(file.path, fs::canonicalize(&note).unwrap());
    }

    #[test]
    fn open_note_reads_file_and_content() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "hello").unwrap();

        let result = open_note(path_string(&note)).unwrap();

        assert_eq!(result.file.name, "note.md");
        assert_eq!(result.content, "hello");
    }

    #[test]
    fn save_note_writes_content() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "old").unwrap();

        let file = save_note(path_string(&note), "new content".to_string()).unwrap();

        assert_eq!(fs::read_to_string(&note).unwrap(), "new content");
        assert_eq!(file.size, 11);
    }

    #[test]
    fn create_note_creates_file() {
        let dir = tempfile::tempdir().unwrap();

        let file = create_note(path_string(dir.path()), "new.md".to_string()).unwrap();

        assert!(file.path.exists());
        assert_eq!(file.name, "new.md");
    }

    #[test]
    fn delete_note_removes_file() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "hello").unwrap();

        delete_note(path_string(&note)).unwrap();

        assert!(!note.exists());
    }

    #[test]
    fn move_note_moves_file_to_dest_dir() {
        let dir = tempfile::tempdir().unwrap();
        let source_dir = dir.path().join("source");
        let dest_dir = dir.path().join("dest");
        fs::create_dir_all(&source_dir).unwrap();
        fs::create_dir_all(&dest_dir).unwrap();
        let note = source_dir.join("note.md");
        fs::write(&note, "hello").unwrap();

        let file = move_note(path_string(&note), path_string(&dest_dir)).unwrap();

        assert!(!note.exists());
        assert_eq!(
            file.path,
            fs::canonicalize(dest_dir.join("note.md")).unwrap()
        );
        assert!(file.path.exists());
    }

    #[test]
    fn copy_note_copies_file_to_dest_dir() {
        let dir = tempfile::tempdir().unwrap();
        let source_dir = dir.path().join("source");
        let dest_dir = dir.path().join("dest");
        fs::create_dir_all(&source_dir).unwrap();
        fs::create_dir_all(&dest_dir).unwrap();
        let note = source_dir.join("note.md");
        fs::write(&note, "hello").unwrap();

        let file = copy_note(path_string(&note), path_string(&dest_dir)).unwrap();

        assert!(note.exists());
        assert_eq!(
            file.path,
            fs::canonicalize(dest_dir.join("note.md")).unwrap()
        );
        assert_eq!(fs::read_to_string(&file.path).unwrap(), "hello");
    }

    #[test]
    fn open_note_missing_file_maps_io_error() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("missing.md");

        let err = open_note(path_string(&missing)).unwrap_err();

        assert_eq!(err.kind, "io");
        assert!(!err.message.is_empty());
    }
}
