use std::{
    fs,
    io::{self, ErrorKind},
    path::{Path, PathBuf},
};

use crate::fileio::{errors::ChinuuFileIoError, reader::new_file, types::File};

pub fn delete_file(file: &File) -> Result<(), ChinuuFileIoError> {
    fs::remove_file(&file.path).map_err(|err| ChinuuFileIoError::io(&file.path, err))
}

pub fn copy_file(file: &File, dest_dir: impl AsRef<Path>) -> Result<File, ChinuuFileIoError> {
    let dest = destination_path(file, dest_dir.as_ref())?;
    copy_to_new(&file.path, &dest)?;
    new_file(&dest)
}

pub fn move_file(file: &File, dest_dir: impl AsRef<Path>) -> Result<File, ChinuuFileIoError> {
    let dest = destination_path(file, dest_dir.as_ref())?;
    ensure_absent(&dest)?;

    match fs::rename(&file.path, &dest) {
        Ok(()) => new_file(&dest),
        Err(err) if err.kind() == ErrorKind::CrossesDevices => {
            copy_to_new(&file.path, &dest)?;
            if let Err(remove_err) = fs::remove_file(&file.path) {
                let _ = fs::remove_file(&dest);
                return Err(ChinuuFileIoError::io(&file.path, remove_err));
            }
            new_file(&dest)
        }
        Err(err) if err.kind() == ErrorKind::NotFound => {
            Err(ChinuuFileIoError::io(&file.path, err))
        }
        Err(err) => Err(ChinuuFileIoError::io(&dest, err)),
    }
}

fn destination_path(file: &File, dest_dir: &Path) -> Result<PathBuf, ChinuuFileIoError> {
    let name = file.path.file_name().ok_or_else(|| {
        ChinuuFileIoError::FailedPathConversion(file.path.to_string_lossy().into_owned())
    })?;
    Ok(dest_dir.join(name))
}

fn ensure_absent(dest: &Path) -> Result<(), ChinuuFileIoError> {
    match fs::symlink_metadata(dest) {
        Ok(_) => Err(ChinuuFileIoError::io(
            dest,
            io::Error::new(ErrorKind::AlreadyExists, "destination already exists"),
        )),
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(()),
        Err(err) => Err(ChinuuFileIoError::io(dest, err)),
    }
}

fn copy_to_new(source: &Path, dest: &Path) -> Result<(), ChinuuFileIoError> {
    let mut reader = fs::File::open(source).map_err(|err| ChinuuFileIoError::io(source, err))?;
    let mut writer = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(dest)
        .map_err(|err| ChinuuFileIoError::io(dest, err))?;

    if let Err(err) = io::copy(&mut reader, &mut writer) {
        drop(writer);
        let _ = fs::remove_file(dest);
        return Err(ChinuuFileIoError::io(dest, err));
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fileio::writer::create_file;

    #[test]
    fn copy_rejects_existing_destination() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir_all(&src).unwrap();
        fs::create_dir_all(&dst).unwrap();

        let file = create_file(&src, "note.md".into()).unwrap();
        create_file(&dst, "note.md".into()).unwrap();

        let err = copy_file(&file, &dst).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
    }

    #[test]
    fn copy_move_delete_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        let moved_dir = dir.path().join("moved");
        fs::create_dir_all(&src).unwrap();
        fs::create_dir_all(&dst).unwrap();
        fs::create_dir_all(&moved_dir).unwrap();

        let file = create_file(&src, "note.md".into()).unwrap();
        let file = crate::fileio::writer::write_string(&file, "hello".into()).unwrap();

        let copied = copy_file(&file, &dst).unwrap();
        assert_eq!(copied.name, "note.md");
        let copied_path = fs::canonicalize(dst.join("note.md")).unwrap();
        assert_eq!(copied.path, copied_path);
        assert_eq!(
            copied.id,
            crate::fileio::helpers::generate_path_id(&copied_path)
        );
        assert_eq!(copied.size, 5);
        assert!(file.path.exists());

        let moved = move_file(&file, &moved_dir).unwrap();
        let moved_path = fs::canonicalize(moved_dir.join("note.md")).unwrap();
        assert_eq!(moved.path, moved_path);
        assert_eq!(
            moved.id,
            crate::fileio::helpers::generate_path_id(&moved_path)
        );
        assert!(!file.path.exists());

        delete_file(&moved).unwrap();
        assert!(!moved.path.exists());
    }

    #[test]
    fn move_missing_source_reports_source_path() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir_all(&src).unwrap();
        fs::create_dir_all(&dst).unwrap();

        let file = create_file(&src, "note.md".into()).unwrap();
        fs::remove_file(&file.path).unwrap();

        let err = move_file(&file, &dst).err().unwrap();
        match err {
            ChinuuFileIoError::Io { path, source } => {
                assert_eq!(path, file.path);
                assert_eq!(source.kind(), std::io::ErrorKind::NotFound);
            }
            other => panic!("unexpected error: {other:?}"),
        }
    }

    #[test]
    fn move_rejects_existing_destination() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir_all(&src).unwrap();
        fs::create_dir_all(&dst).unwrap();

        let file = create_file(&src, "note.md".into()).unwrap();
        create_file(&dst, "note.md".into()).unwrap();

        let err = move_file(&file, &dst).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
        assert!(file.path.exists());
    }
}
