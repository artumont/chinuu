use std::{
    fs,
    io::{self, ErrorKind},
    path::{Path, PathBuf},
};

use crate::fileio::{
    errors::ChinuuFileIoError,
    reader::{new_file, new_folder},
    types::{File, Folder},
    writer::is_single_normal_component,
};

pub fn delete_file(file: &File) -> Result<(), ChinuuFileIoError> {
    fs::remove_file(&file.path).map_err(|err| ChinuuFileIoError::io(&file.path, err))
}

pub fn delete_permanently(file: &File) -> Result<(), ChinuuFileIoError> {
    delete_file(file)
}

/// Permanently removes a folder tree. Callers guard the workspace root.
pub fn delete_folder(folder: &Folder) -> Result<(), ChinuuFileIoError> {
    fs::remove_dir_all(&folder.path).map_err(|err| ChinuuFileIoError::io(&folder.path, err))
}

pub fn rename_file(file: &File, new_name: String) -> Result<File, ChinuuFileIoError> {
    let dest = rename_destination(&file.path, &new_name)?;
    fs::rename(&file.path, &dest).map_err(|err| ChinuuFileIoError::io(&file.path, err))?;
    new_file(&dest)
}

pub fn rename_folder(folder: &Folder, new_name: String) -> Result<Folder, ChinuuFileIoError> {
    let dest = rename_destination(&folder.path, &new_name)?;
    fs::rename(&folder.path, &dest).map_err(|err| ChinuuFileIoError::io(&folder.path, err))?;
    new_folder(&dest)
}

fn rename_destination(source: &Path, new_name: &str) -> Result<PathBuf, ChinuuFileIoError> {
    if !is_single_normal_component(new_name) {
        return Err(ChinuuFileIoError::FailedPathConversion(new_name.to_owned()));
    }
    let parent = source.parent().ok_or_else(|| {
        ChinuuFileIoError::FailedPathConversion(source.to_string_lossy().into_owned())
    })?;
    let dest = parent.join(new_name);
    ensure_absent(&dest)?;
    Ok(dest)
}

/// Moves a file to the system trash. Callers guard the workspace root.
pub fn trash_file(file: &File) -> Result<(), ChinuuFileIoError> {
    trash::delete(&file.path).map_err(|err| ChinuuFileIoError::trash(&file.path, err))
}

/// Moves a folder to the system trash. Callers guard the workspace root.
pub fn trash_folder(folder: &Folder) -> Result<(), ChinuuFileIoError> {
    trash::delete(&folder.path).map_err(|err| ChinuuFileIoError::trash(&folder.path, err))
}

pub fn copy_file(file: &File, dest_dir: impl AsRef<Path>) -> Result<File, ChinuuFileIoError> {
    let dest = destination_path(&file.path, dest_dir.as_ref())?;
    copy_to_new(&file.path, &dest)?;
    new_file(&dest)
}

pub fn move_file(file: &File, dest_dir: impl AsRef<Path>) -> Result<File, ChinuuFileIoError> {
    let dest = destination_path(&file.path, dest_dir.as_ref())?;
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

pub fn move_folder(folder: &Folder, dest_dir: impl AsRef<Path>) -> Result<Folder, ChinuuFileIoError> {
    let dest_dir_path = dest_dir.as_ref();
    let dest_dir = fs::canonicalize(dest_dir_path)
        .map_err(|err| ChinuuFileIoError::io(dest_dir_path, err))?;
    if !dest_dir.is_dir() {
        return Err(ChinuuFileIoError::NotADirectory(dest_dir));
    }
    if dest_dir == folder.path || dest_dir.starts_with(&folder.path) {
        return Err(ChinuuFileIoError::InvalidMove {
            source: folder.path.clone(),
            destination: dest_dir,
        });
    }
    let dest = destination_path(&folder.path, &dest_dir)?;
    if dest == folder.path {
        return Err(ChinuuFileIoError::InvalidMove {
            source: folder.path.clone(),
            destination: dest,
        });
    }
    ensure_absent(&dest)?;

    match fs::rename(&folder.path, &dest) {
        Ok(()) => new_folder(&dest),
        Err(err) if err.kind() == ErrorKind::NotFound => {
            Err(ChinuuFileIoError::io(&folder.path, err))
        }
        Err(err) => Err(ChinuuFileIoError::io(&dest, err)),
    }
}

fn destination_path(source: &Path, dest_dir: &Path) -> Result<PathBuf, ChinuuFileIoError> {
    let name = source.file_name().ok_or_else(|| {
        ChinuuFileIoError::FailedPathConversion(source.to_string_lossy().into_owned())
    })?;
    Ok(dest_dir.join(name))
}

/// Copies a file into `dest_dir`, creating the directory when missing.
///
/// An existing file is never overwritten: the copy gets a numbered sibling such
/// as `photo-1.jpg`. A file already in `dest_dir` is returned unchanged, so
/// importing media that is already in place does not duplicate it.
pub fn import_file(file: &File, dest_dir: impl AsRef<Path>) -> Result<File, ChinuuFileIoError> {
    let dest_dir = dest_dir.as_ref();
    fs::create_dir_all(dest_dir).map_err(|err| ChinuuFileIoError::io(dest_dir, err))?;
    let dest_dir =
        fs::canonicalize(dest_dir).map_err(|err| ChinuuFileIoError::io(dest_dir, err))?;
    let source_parent = file.path.parent().ok_or_else(|| {
        ChinuuFileIoError::FailedPathConversion(file.path.to_string_lossy().into_owned())
    })?;
    if source_parent == dest_dir {
        return new_file(&file.path);
    }

    let name = file
        .path
        .file_name()
        .ok_or_else(|| {
            ChinuuFileIoError::FailedPathConversion(file.path.to_string_lossy().into_owned())
        })?
        .to_string_lossy()
        .into_owned();

    for index in 0..10_000usize {
        let dest = dest_dir.join(numbered_name(&name, index));
        match copy_to_new(&file.path, &dest) {
            Ok(()) => return new_file(&dest),
            Err(ChinuuFileIoError::Io { source, .. })
                if source.kind() == ErrorKind::AlreadyExists =>
            {
                continue;
            }
            Err(err) => return Err(err),
        }
    }

    Err(ChinuuFileIoError::io(
        &dest_dir,
        io::Error::new(
            ErrorKind::AlreadyExists,
            "unable to pick an unused media filename",
        ),
    ))
}

fn numbered_name(name: &str, index: usize) -> String {
    if index == 0 {
        return name.to_owned();
    }
    let path = Path::new(name);
    let stem = path
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or(name);
    match path.extension().and_then(|extension| extension.to_str()) {
        Some(extension) if !extension.is_empty() => format!("{stem}-{index}.{extension}"),
        _ => format!("{stem}-{index}"),
    }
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
    use crate::fileio::{
        reader::read_string,
        writer::{create_file, create_folder, write_string},
    };

    #[test]
    fn rename_file_renames_in_same_directory() {
        let dir = tempfile::tempdir().unwrap();
        let file = create_file(dir.path(), "old.md".into()).unwrap();
        let file = write_string(&file, "hello".into()).unwrap();

        let renamed = rename_file(&file, "new.md".into()).unwrap();

        assert!(!file.path.exists());
        assert_eq!(renamed.name, "new.md");
        assert_eq!(
            renamed.path,
            fs::canonicalize(dir.path().join("new.md")).unwrap()
        );
        assert_eq!(
            renamed.id,
            crate::fileio::helpers::generate_path_id(&renamed.path)
        );
        assert_eq!(read_string(&renamed).unwrap(), "hello");
    }

    #[test]
    fn rename_file_rejects_existing_destination() {
        let dir = tempfile::tempdir().unwrap();
        let source = create_file(dir.path(), "source.md".into()).unwrap();
        create_file(dir.path(), "dest.md".into()).unwrap();

        let err = rename_file(&source, "dest.md".into()).unwrap_err();

        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
        assert!(source.path.exists());
    }

    #[test]
    fn rename_file_rejects_bad_names() {
        let dir = tempfile::tempdir().unwrap();
        let source = create_file(dir.path(), "source.md".into()).unwrap();

        for bad in ["../evil.md", "/etc/x", "a/b.md"] {
            let err = rename_file(&source, bad.into()).unwrap_err();
            assert!(
                matches!(err, ChinuuFileIoError::FailedPathConversion(_)),
                "{bad} returned unexpected error: {err:?}"
            );
        }
        assert!(source.path.exists());
        assert!(!dir.path().join("evil.md").exists());
    }

    #[test]
    fn rename_folder_renames_directory() {
        let dir = tempfile::tempdir().unwrap();
        let folder = create_folder(dir.path(), "old".into()).unwrap();
        create_file(&folder.path, "note.md".into()).unwrap();

        let renamed = rename_folder(&folder, "new".into()).unwrap();

        assert!(!folder.path.exists());
        assert_eq!(renamed.name, "new");
        assert_eq!(
            renamed.path,
            fs::canonicalize(dir.path().join("new")).unwrap()
        );
        assert!(renamed.path.join("note.md").exists());
    }

    #[test]
    fn rename_folder_rejects_existing_destination() {
        let dir = tempfile::tempdir().unwrap();
        let source = create_folder(dir.path(), "source".into()).unwrap();
        create_folder(dir.path(), "dest".into()).unwrap();

        let err = rename_folder(&source, "dest".into()).unwrap_err();

        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
        assert!(source.path.exists());
    }

    #[test]
    fn trash_file_removes_source() {
        let dir = tempfile::tempdir().unwrap();
        let file = create_file(dir.path(), "trash-me.md".into()).unwrap();
        let path = file.path.clone();

        trash_file(&file).unwrap();

        assert!(!path.exists());
    }

    #[test]
    fn delete_folder_removes_tree() {
        let dir = tempfile::tempdir().unwrap();
        let folder = create_folder(dir.path(), "notes".into()).unwrap();
        create_file(&folder.path, "note.md".into()).unwrap();

        delete_folder(&folder).unwrap();

        assert!(!folder.path.exists());
    }

    #[test]
    fn import_file_creates_destination_and_picks_unique_names() {
        let dir = tempfile::tempdir().unwrap();
        let source_dir = dir.path().join("source");
        let media_dir = dir.path().join("notes").join("media");
        fs::create_dir_all(&source_dir).unwrap();
        let source_path = source_dir.join("photo.jpg");
        fs::write(&source_path, [0xff, 0xd8, 0xff, 0xe0]).unwrap();
        let source = new_file(&source_path).unwrap();

        let first = import_file(&source, &media_dir).unwrap();
        assert_eq!(first.name, "photo.jpg");
        assert_eq!(
            first.path,
            fs::canonicalize(media_dir.join("photo.jpg")).unwrap()
        );
        assert_eq!(fs::read(&first.path).unwrap(), [0xff, 0xd8, 0xff, 0xe0]);

        let second = import_file(&source, &media_dir).unwrap();
        assert_eq!(second.name, "photo-1.jpg");
        assert_eq!(
            second.path,
            fs::canonicalize(media_dir.join("photo-1.jpg")).unwrap()
        );
        assert_eq!(fs::read(&second.path).unwrap(), [0xff, 0xd8, 0xff, 0xe0]);
        assert!(source_path.exists());
    }

    #[test]
    fn import_file_returns_file_already_in_destination() {
        let dir = tempfile::tempdir().unwrap();
        let media_dir = dir.path().join("media");
        fs::create_dir_all(&media_dir).unwrap();
        let path = media_dir.join("photo.jpg");
        fs::write(&path, [0xff, 0xd8]).unwrap();
        let source = new_file(&path).unwrap();

        let imported = import_file(&source, &media_dir).unwrap();

        assert_eq!(imported.path, source.path);
        assert_eq!(fs::read_dir(&media_dir).unwrap().count(), 1);
    }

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

    #[test]
    fn move_folder_moves_directory_tree() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir_all(&src).unwrap();
        fs::create_dir_all(&dst).unwrap();

        let folder = create_folder(&src, "notes".into()).unwrap();
        let note = create_file(&folder.path, "note.md".into()).unwrap();
        let renamed = rename_file(&note, "renamed.md".into()).unwrap();
        assert_eq!(renamed.name, "renamed.md");

        let moved = move_folder(&folder, &dst).unwrap();

        assert!(!folder.path.exists());
        assert_eq!(moved.path, fs::canonicalize(dst.join("notes")).unwrap());
        assert!(moved.path.join("renamed.md").exists());
    }

    #[test]
    fn move_folder_rejects_itself_descendants_and_same_parent() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("root");
        let folder_path = root.join("notes");
        let child_path = folder_path.join("daily");
        fs::create_dir_all(&child_path).unwrap();
        let folder = new_folder(&folder_path).unwrap();

        let self_err = move_folder(&folder, &folder_path).unwrap_err();
        assert!(matches!(
            self_err,
            ChinuuFileIoError::InvalidMove { .. }
        ));
        let child_err = move_folder(&folder, &child_path).unwrap_err();
        assert!(matches!(
            child_err,
            ChinuuFileIoError::InvalidMove { .. }
        ));
        let parent_err = move_folder(&folder, &root).unwrap_err();
        assert!(matches!(
            parent_err,
            ChinuuFileIoError::InvalidMove { .. }
        ));
        assert!(folder.path.exists());
    }

    #[test]
    fn move_folder_rejects_existing_destination() {
        let dir = tempfile::tempdir().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir_all(&src).unwrap();
        fs::create_dir_all(&dst).unwrap();

        let folder = create_folder(&src, "notes".into()).unwrap();
        create_folder(&dst, "notes".into()).unwrap();

        let err = move_folder(&folder, &dst).unwrap_err();
        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
        assert!(folder.path.exists());
    }
}
