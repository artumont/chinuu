use std::{
    fs,
    io::{self, ErrorKind, Write},
    path::{Component, Path},
    sync::atomic::{AtomicU64, Ordering},
};

use crate::fileio::{errors::ChinuuFileIoError, reader::new_file, types::File};

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

pub fn create_file(path: impl AsRef<Path>, filename: String) -> Result<File, ChinuuFileIoError> {
    if !is_single_normal_component(&filename) {
        return Err(ChinuuFileIoError::FailedPathConversion(filename));
    }
    let target = path.as_ref().join(&filename);

    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
        .map_err(|err| ChinuuFileIoError::io(&target, err))?;

    new_file(&target)
}

pub fn write_bytes(file: &File, content: Vec<u8>) -> Result<File, ChinuuFileIoError> {
    write_atomic(&file.path, &content)?;
    new_file(&file.path)
}

pub fn write_string(file: &File, content: String) -> Result<File, ChinuuFileIoError> {
    write_atomic(&file.path, content.as_bytes())?;
    new_file(&file.path)
}

fn is_single_normal_component(filename: &str) -> bool {
    let mut components = Path::new(filename).components();
    matches!(components.next(), Some(Component::Normal(_))) && components.next().is_none()
}

fn write_atomic(path: &Path, content: &[u8]) -> Result<(), ChinuuFileIoError> {
    let parent = path.parent().ok_or_else(|| {
        ChinuuFileIoError::FailedPathConversion(path.to_string_lossy().into_owned())
    })?;
    let file_name = path
        .file_name()
        .ok_or_else(|| {
            ChinuuFileIoError::FailedPathConversion(path.to_string_lossy().into_owned())
        })?
        .to_string_lossy();

    let mut temp = None;
    for _ in 0..16 {
        let counter = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let candidate = parent.join(format!(
            ".{}.tmp-{}-{counter}",
            file_name,
            std::process::id()
        ));
        match fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&candidate)
        {
            Ok(handle) => {
                temp = Some((candidate, handle));
                break;
            }
            Err(err) if err.kind() == ErrorKind::AlreadyExists => continue,
            Err(err) => return Err(ChinuuFileIoError::io(&candidate, err)),
        }
    }
    let (temp_path, mut handle) = temp.ok_or_else(|| {
        ChinuuFileIoError::io(
            path,
            io::Error::new(ErrorKind::AlreadyExists, "unable to create temp file"),
        )
    })?;

    if let Err(err) = handle.write_all(content).and_then(|_| handle.sync_all()) {
        drop(handle);
        let _ = fs::remove_file(&temp_path);
        return Err(ChinuuFileIoError::io(&temp_path, err));
    }
    drop(handle);

    if let Err(err) = fs::rename(&temp_path, path) {
        let _ = fs::remove_file(&temp_path);
        return Err(ChinuuFileIoError::io(path, err));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fileio::reader::{read_bytes, read_string};

    #[test]
    fn create_file_rejects_existing_file() {
        let dir = tempfile::tempdir().unwrap();
        let first = create_file(dir.path(), "note.md".into()).unwrap();
        assert_eq!(first.name, "note.md");
        assert_eq!(first.size, 0);

        let err = create_file(dir.path(), "note.md".into()).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
    }

    #[test]
    fn create_file_rejects_non_single_component_filenames() {
        let dir = tempfile::tempdir().unwrap();
        let base = dir.path().join("vault");
        fs::create_dir(&base).unwrap();

        for bad in ["../evil.md", "/etc/x", "a/b.md"] {
            let err = create_file(&base, bad.into()).err().unwrap();
            assert!(
                matches!(err, ChinuuFileIoError::FailedPathConversion(_)),
                "{bad} returned unexpected error: {err:?}"
            );
        }
        assert!(!dir.path().join("evil.md").exists());
        assert!(!base.join("a").exists());
    }

    #[test]
    fn write_string_and_bytes_refresh_size() {
        let dir = tempfile::tempdir().unwrap();
        let file = create_file(dir.path(), "note.md".into()).unwrap();

        let file = write_string(&file, "hello".into()).unwrap();
        assert_eq!(file.size, 5);
        assert_eq!(read_string(&file).unwrap(), "hello");

        let file = write_bytes(&file, vec![1, 2, 3]).unwrap();
        assert_eq!(file.size, 3);
        assert_eq!(read_bytes(&file).unwrap(), vec![1, 2, 3]);
        assert_eq!(file.id, generate_id(&dir.path().join("note.md")));
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    fn generate_id(path: &Path) -> String {
        let canonical = fs::canonicalize(path).unwrap();
        crate::fileio::helpers::generate_path_id(canonical)
    }
}
