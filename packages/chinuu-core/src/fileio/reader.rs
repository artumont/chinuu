use std::{fs, path::Path};

use crate::fileio::{
    errors::ChinuuFileIoError,
    helpers::generate_path_id,
    types::{File, Folder},
};

pub fn new_file(path: impl AsRef<Path>) -> Result<File, ChinuuFileIoError> {
    let path = path.as_ref();
    let canonical = fs::canonicalize(path).map_err(|err| ChinuuFileIoError::io(path, err))?;
    let metadata =
        fs::metadata(&canonical).map_err(|err| ChinuuFileIoError::io(&canonical, err))?;

    if !metadata.is_file() {
        return Err(ChinuuFileIoError::NotAFile(canonical));
    }

    let name = canonical
        .file_name()
        .ok_or_else(|| {
            ChinuuFileIoError::FailedPathConversion(canonical.to_string_lossy().into_owned())
        })?
        .to_string_lossy()
        .into_owned();
    let id = generate_path_id(&canonical);

    Ok(File {
        id,
        name,
        path: canonical,
        size: metadata.len(),
    })
}

pub fn new_folder(path: impl AsRef<Path>) -> Result<Folder, ChinuuFileIoError> {
    let path = path.as_ref();
    let canonical = fs::canonicalize(path).map_err(|err| ChinuuFileIoError::io(path, err))?;
    let metadata =
        fs::metadata(&canonical).map_err(|err| ChinuuFileIoError::io(&canonical, err))?;

    if !metadata.is_dir() {
        return Err(ChinuuFileIoError::NotADirectory(canonical));
    }

    let name = canonical
        .file_name()
        .ok_or_else(|| {
            ChinuuFileIoError::FailedPathConversion(canonical.to_string_lossy().into_owned())
        })?
        .to_string_lossy()
        .into_owned();
    let id = generate_path_id(&canonical);

    Ok(Folder {
        id,
        name,
        path: canonical,
        children: Vec::new(),
    })
}

pub fn read_string(file: &File) -> Result<String, ChinuuFileIoError> {
    fs::read_to_string(&file.path).map_err(|err| ChinuuFileIoError::io(&file.path, err))
}

pub fn read_bytes(file: &File) -> Result<Vec<u8>, ChinuuFileIoError> {
    fs::read(&file.path).map_err(|err| ChinuuFileIoError::io(&file.path, err))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_file_reads_metadata_and_rejects_directories() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "hello").unwrap();

        let file = new_file(&path).unwrap();
        assert_eq!(file.path, fs::canonicalize(&path).unwrap());
        assert_eq!(file.name, "note.md");
        assert_eq!(file.size, 5);
        assert_eq!(file.id, generate_path_id(&file.path));

        let err = new_file(dir.path()).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::NotAFile(_)));
    }

    #[test]
    fn new_folder_reads_metadata_and_rejects_files() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes");
        fs::create_dir(&path).unwrap();

        let folder = new_folder(&path).unwrap();
        assert_eq!(folder.path, fs::canonicalize(&path).unwrap());
        assert_eq!(folder.name, "notes");
        assert!(folder.children.is_empty());
        assert_eq!(folder.id, generate_path_id(&folder.path));

        let file_path = dir.path().join("note.md");
        fs::write(&file_path, "hello").unwrap();
        let err = new_folder(&file_path).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::NotADirectory(_)));
    }

    #[test]
    fn read_string_and_bytes_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "hello").unwrap();
        let file = new_file(&path).unwrap();

        assert_eq!(read_string(&file).unwrap(), "hello");
        assert_eq!(read_bytes(&file).unwrap(), b"hello");
    }

    #[test]
    fn read_bytes_reads_non_utf8_as_binary() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("photo.jpg");
        let bytes = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x80];
        fs::write(&path, bytes).unwrap();
        let file = new_file(&path).unwrap();

        assert_eq!(read_bytes(&file).unwrap(), bytes);
        let err = read_string(&file).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::Io { path: p, .. } if p == file.path));
    }

    #[test]
    fn read_missing_file_is_io_error() {
        let dir = tempfile::tempdir().unwrap();
        let path = fs::canonicalize(dir.path()).unwrap().join("missing.md");
        let file = File {
            id: "id".into(),
            name: "missing.md".into(),
            path: path.clone(),
            size: 0,
        };

        let err = read_string(&file).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::Io { path: p, .. } if p == path));
    }
}
