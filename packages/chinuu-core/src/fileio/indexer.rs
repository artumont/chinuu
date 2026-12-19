use std::{
    collections::HashMap,
    fs, io,
    path::{Path, PathBuf},
};

use ignore::WalkBuilder;

use crate::fileio::{
    errors::ChinuuFileIoError,
    helpers::generate_path_id,
    types::{File, Folder, FsIndex, FsNode},
};

pub fn index(root: impl AsRef<Path>) -> Result<FsIndex, ChinuuFileIoError> {
    let root = root.as_ref();
    let root_path = fs::canonicalize(root).map_err(|err| ChinuuFileIoError::io(root, err))?;

    if !root_path.is_dir() {
        return Err(ChinuuFileIoError::NotADirectory(root_path));
    }

    let mut folders: HashMap<PathBuf, Folder> = HashMap::new();
    let mut file_entries: Vec<(PathBuf, File)> = Vec::new();

    let root_id = generate_path_id(&root_path);
    folders.insert(
        root_path.clone(),
        Folder {
            id: root_id,
            name: folder_name(&root_path),
            path: root_path.clone(),
            children: Vec::new(),
        },
    );

    // Symlinks are neither indexed nor traversed.
    let walker = WalkBuilder::new(&root_path)
        .git_ignore(true)
        .require_git(false)
        .parents(false)
        .git_global(false)
        .hidden(true)
        .follow_links(false)
        .build();

    for entry in walker {
        let entry =
            entry.map_err(|err| ChinuuFileIoError::io(&root_path, io::Error::other(err)))?;
        let path = entry.path();

        if path == root_path {
            continue;
        }
        if !path.is_absolute() {
            return Err(ChinuuFileIoError::FailedPathConversion(
                path.to_string_lossy().into_owned(),
            ));
        }
        path.strip_prefix(&root_path)
            .map_err(|_| ChinuuFileIoError::strip_prefix(&root_path, path))?;

        let file_type = entry.file_type().ok_or_else(|| {
            ChinuuFileIoError::FailedPathConversion(path.to_string_lossy().into_owned())
        })?;
        let id = generate_path_id(path);

        if file_type.is_dir() {
            folders.insert(
                path.to_path_buf(),
                Folder {
                    id,
                    name: folder_name(path),
                    path: path.to_path_buf(),
                    children: Vec::new(),
                },
            );
        } else if file_type.is_file() {
            let metadata = entry
                .metadata()
                .map_err(|err| ChinuuFileIoError::io(path, io::Error::other(err)))?;
            let parent = path
                .parent()
                .ok_or_else(|| {
                    ChinuuFileIoError::FailedPathConversion(path.to_string_lossy().into_owned())
                })?
                .to_path_buf();
            file_entries.push((
                parent,
                File {
                    id,
                    name: folder_name(path),
                    path: path.to_path_buf(),
                    size: metadata.len(),
                },
            ));
        }
    }

    let mut flat_index: HashMap<String, FsNode> = HashMap::new();

    for (parent, file) in file_entries {
        let folder = folders.get_mut(&parent).ok_or_else(|| {
            ChinuuFileIoError::FailedPathConversion(parent.to_string_lossy().into_owned())
        })?;
        folder.children.push(file.clone());
        flat_index.insert(file.id.clone(), FsNode::File(file));
    }

    for (_, mut folder) in folders {
        folder.children.sort_by(|a, b| a.name.cmp(&b.name));
        flat_index.insert(folder.id.clone(), FsNode::Folder(folder));
    }

    Ok(FsIndex {
        root_path,
        flat_index,
    })
}

fn folder_name(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entries_in(flat_index: &HashMap<String, FsNode>) -> Vec<(String, bool)> {
        let mut entries: Vec<_> = flat_index
            .values()
            .map(|node| match node {
                FsNode::File(file) => (file.name.clone(), true),
                FsNode::Folder(folder) => (folder.name.clone(), false),
            })
            .collect();
        entries.sort();
        entries
    }

    #[test]
    fn index_skips_hidden_and_gitignored_and_is_stable() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("vault");
        fs::create_dir_all(root.join("nested/deep")).unwrap();
        fs::write(root.join(".gitignore"), "ignored.md\n").unwrap();
        fs::write(root.join("b.md"), "b").unwrap();
        fs::write(root.join("a.md"), "a").unwrap();
        fs::write(root.join("ignored.md"), "x").unwrap();
        fs::write(root.join(".hidden.md"), "x").unwrap();
        fs::write(root.join(".chinuu-workspace"), "{}").unwrap();
        fs::write(root.join("nested/c.md"), "c").unwrap();
        fs::write(root.join("nested/deep/d.md"), "d").unwrap();

        let first = index(&root).unwrap();
        let canonical_root = fs::canonicalize(&root).unwrap();
        assert_eq!(first.root_path, canonical_root);

        let names = entries_in(&first.flat_index);
        assert!(names.contains(&("a.md".into(), true)));
        assert!(names.contains(&("b.md".into(), true)));
        assert!(names.contains(&("c.md".into(), true)));
        assert!(names.contains(&("d.md".into(), true)));
        assert!(names.contains(&("nested".into(), false)));
        assert!(names.contains(&("deep".into(), false)));
        assert!(!names.iter().any(|(name, _)| name == "ignored.md"));
        assert!(!names.iter().any(|(name, _)| name == ".hidden.md"));
        assert!(!names.iter().any(|(name, _)| name == ".chinuu-workspace"));

        let root_id = generate_path_id(&canonical_root);
        let FsNode::Folder(root_folder) = first.flat_index.get(&root_id).unwrap() else {
            panic!("root entry must be folder");
        };
        assert_eq!(
            root_folder
                .children
                .iter()
                .map(|file| file.name.as_str())
                .collect::<Vec<_>>(),
            vec!["a.md", "b.md"]
        );

        let nested_id = generate_path_id(canonical_root.join("nested"));
        let FsNode::Folder(nested_folder) = first.flat_index.get(&nested_id).unwrap() else {
            panic!("nested entry must be folder");
        };
        assert_eq!(nested_folder.children.len(), 1);
        assert_eq!(nested_folder.children[0].name, "c.md");

        let second = index(&root).unwrap();
        let mut first_ids: Vec<_> = first.flat_index.keys().cloned().collect();
        let mut second_ids: Vec<_> = second.flat_index.keys().cloned().collect();
        first_ids.sort();
        second_ids.sort();
        assert_eq!(first_ids, second_ids);
        for (id, node) in &first.flat_index {
            let other = second.flat_index.get(id).unwrap();
            match (node, other) {
                (FsNode::File(a), FsNode::File(b)) => {
                    assert_eq!(a.path, b.path);
                    assert_eq!(a.size, b.size);
                }
                (FsNode::Folder(a), FsNode::Folder(b)) => {
                    assert_eq!(a.path, b.path);
                    assert_eq!(a.children.len(), b.children.len());
                }
                _ => panic!("node kind changed across reindex"),
            }
        }
    }

    #[test]
    fn index_rejects_file_root_and_missing_root() {
        let dir = tempfile::tempdir().unwrap();
        let file_path = dir.path().join("note.md");
        fs::write(&file_path, "x").unwrap();

        let err = index(&file_path).err().unwrap();
        assert!(matches!(err, ChinuuFileIoError::NotADirectory(_)));

        let err = index(dir.path().join("missing")).err().unwrap();
        assert!(matches!(err, ChinuuFileIoError::Io { .. }));
    }

    #[test]
    fn writer_file_matches_index_entries() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("vault");
        fs::create_dir(&root).unwrap();

        let created = crate::fileio::writer::create_file(&root, "note.md".into()).unwrap();
        let written = crate::fileio::writer::write_string(&created, "hello".into()).unwrap();
        let indexed = index(&root).unwrap();

        let FsNode::File(node) = indexed.flat_index.get(&written.id).unwrap() else {
            panic!("writer file must be indexed as a file");
        };
        assert_eq!(node.id, written.id);
        assert_eq!(node.path, written.path);
        assert_eq!(node.size, written.size);

        let root_id = generate_path_id(&indexed.root_path);
        let FsNode::Folder(folder) = indexed.flat_index.get(&root_id).unwrap() else {
            panic!("root entry must be folder");
        };
        let child = folder
            .children
            .iter()
            .find(|child| child.name == "note.md")
            .unwrap();
        assert_eq!(child.id, written.id);
        assert_eq!(child.path, written.path);
        assert_eq!(child.size, written.size);
    }

    #[cfg(unix)]
    #[test]
    fn index_skips_symlinks() {
        use std::os::unix::fs::symlink;

        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("vault");
        fs::create_dir_all(root.join("real")).unwrap();
        fs::write(root.join("real/note.md"), "x").unwrap();
        symlink(root.join("real/note.md"), root.join("link.md")).unwrap();
        symlink(root.join("real"), root.join("linkdir")).unwrap();

        let indexed = index(&root).unwrap();
        let names = entries_in(&indexed.flat_index);
        assert!(!names.iter().any(|(name, _)| name == "link.md"));
        assert!(!names.iter().any(|(name, _)| name == "linkdir"));

        let file_count = indexed
            .flat_index
            .values()
            .filter(|node| matches!(node, FsNode::File(_)))
            .count();
        let folder_count = indexed
            .flat_index
            .values()
            .filter(|node| matches!(node, FsNode::Folder(_)))
            .count();
        assert_eq!(file_count, 1);
        assert_eq!(folder_count, 2);
    }
}
