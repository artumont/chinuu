use chinuu_core::fileio::{errors::ChinuuFileIoError, indexer, manager, reader, types, writer};
use git2::{build::CheckoutBuilder, ErrorCode, Repository, Status, StatusOptions};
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

impl From<git2::Error> for ChinuuErrorDto {
    fn from(err: git2::Error) -> Self {
        Self {
            kind: "git".to_string(),
            message: err.message().to_string(),
        }
    }
}

fn git_error(message: String) -> ChinuuErrorDto {
    ChinuuErrorDto {
        kind: "git".to_string(),
        message,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteContent {
    pub file: types::File,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitStatusEntry {
    pub path: String,
    pub abs_path: String,
    pub status: String,
    pub staged: bool,
    pub unstaged: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitPushState {
    pub has_upstream: bool,
    pub ahead: usize,
    pub behind: usize,
    pub branch: Option<String>,
    pub remote: Option<String>,
}

#[tauri::command]
pub fn open_devtools(window: tauri::WebviewWindow) -> Result<(), String> {
    window.open_devtools();
    Ok(())
}

fn is_external_url(url: &str) -> bool {
    let trimmed = url.trim();
    if trimmed.is_empty() || trimmed.chars().any(|ch| ch.is_control()) {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("http://")
        || lower.starts_with("https://")
        || lower.starts_with("mailto:")
        || lower.starts_with("tel:")
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), ChinuuErrorDto> {
    let url = url.trim();
    if !is_external_url(url) {
        return Err(ChinuuErrorDto {
            kind: "invalid".to_string(),
            message: format!("unsupported external URL: {url}"),
        });
    }
    #[cfg(target_os = "windows")]
    let mut command = {
        let mut command = std::process::Command::new("cmd");
        command.args(["/C", "start", ""]).arg(url);
        command
    };
    #[cfg(target_os = "macos")]
    let mut command = {
        let mut command = std::process::Command::new("open");
        command.arg(url);
        command
    };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut command = {
        let mut command = std::process::Command::new("xdg-open");
        command.arg(url);
        command
    };
    command.spawn().map_err(|err| ChinuuErrorDto {
        kind: "io".to_string(),
        message: format!("failed to open external URL: {err}"),
    })?;
    Ok(())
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
pub fn file_metadata(path: String) -> Result<types::File, ChinuuErrorDto> {
    reader::new_file(path).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn folder_exists(path: String) -> bool {
    std::path::Path::new(&path).is_dir()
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
pub fn move_folder(path: String, dest_dir: String) -> Result<types::Folder, ChinuuErrorDto> {
    let folder = reader::new_folder(path)?;
    manager::move_folder(&folder, dest_dir).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn copy_note(path: String, dest_dir: String) -> Result<types::File, ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    manager::copy_file(&file, dest_dir).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn rename_note(path: String, new_name: String) -> Result<types::File, ChinuuErrorDto> {
    let file = reader::new_file(path)?;
    manager::rename_file(&file, new_name).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn create_folder(dir: String, name: String) -> Result<types::Folder, ChinuuErrorDto> {
    writer::create_folder(dir, name).map_err(ChinuuErrorDto::from)
}

/// Copies a dropped file into the note's `media` folder without overwriting
/// existing media. The returned file carries the canonical destination path.
#[tauri::command]
pub fn import_media(source: String, note_path: String) -> Result<types::File, ChinuuErrorDto> {
    let note = reader::new_file(note_path)?;
    let note_dir = note.path.parent().ok_or_else(|| {
        ChinuuErrorDto::from(ChinuuFileIoError::FailedPathConversion(
            note.path.to_string_lossy().into_owned(),
        ))
    })?;
    let source_file = reader::new_file(source)?;
    manager::import_file(&source_file, note_dir.join("media")).map_err(ChinuuErrorDto::from)
}

#[tauri::command]
pub fn rename_folder(path: String, new_name: String) -> Result<types::Folder, ChinuuErrorDto> {
    let folder = reader::new_folder(path)?;
    manager::rename_folder(&folder, new_name).map_err(ChinuuErrorDto::from)
}

/// Moves a path to trash. Callers guard the workspace root.
#[tauri::command]
pub fn trash_path(path: String, is_folder: bool) -> Result<(), ChinuuErrorDto> {
    if is_folder {
        let folder = reader::new_folder(path)?;
        manager::trash_folder(&folder).map_err(ChinuuErrorDto::from)
    } else {
        let file = reader::new_file(path)?;
        manager::trash_file(&file).map_err(ChinuuErrorDto::from)
    }
}

/// Permanently removes a path. Callers guard the workspace root.
#[tauri::command]
pub fn delete_permanently(path: String, is_folder: bool) -> Result<(), ChinuuErrorDto> {
    if is_folder {
        let folder = reader::new_folder(path)?;
        manager::delete_folder(&folder).map_err(ChinuuErrorDto::from)
    } else {
        let file = reader::new_file(path)?;
        manager::delete_permanently(&file).map_err(ChinuuErrorDto::from)
    }
}

fn status_label(status: Status) -> &'static str {
    // Workdir state is newest truth; index-only changes fall back to index flags.
    let has_workdir = status.intersects(
        Status::WT_NEW
            | Status::WT_MODIFIED
            | Status::WT_DELETED
            | Status::WT_RENAMED
            | Status::WT_TYPECHANGE
            | Status::WT_UNREADABLE,
    );
    if has_workdir {
        if status.contains(Status::WT_NEW) {
            return "untracked";
        }
        if status.contains(Status::WT_RENAMED) {
            return "renamed";
        }
        if status.contains(Status::WT_DELETED) {
            return "deleted";
        }
        return "modified";
    }
    if status.contains(Status::INDEX_NEW) {
        return "added";
    }
    if status.contains(Status::INDEX_RENAMED) {
        return "renamed";
    }
    if status.contains(Status::INDEX_DELETED) {
        return "deleted";
    }
    if status.contains(Status::INDEX_MODIFIED) || status.contains(Status::INDEX_TYPECHANGE) {
        return "staged";
    }
    "modified"
}

fn status_entry_path(entry: &git2::StatusEntry<'_>) -> Result<String, ChinuuErrorDto> {
    let status = entry.status();
    if status.contains(Status::WT_RENAMED) {
        if let Some(delta) = entry.index_to_workdir() {
            if let Some(path) = delta.new_file().path() {
                return Ok(path.to_string_lossy().into_owned());
            }
        }
    }
    if status.contains(Status::INDEX_RENAMED) {
        if let Some(delta) = entry.head_to_index() {
            if let Some(path) = delta.new_file().path() {
                return Ok(path.to_string_lossy().into_owned());
            }
        }
    }
    Ok(entry.path()?.to_string())
}

fn open_repository(root: &str) -> Result<(Repository, std::path::PathBuf), ChinuuErrorDto> {
    let repository = Repository::discover(root).map_err(|err| {
        if err.code() == ErrorCode::NotFound {
            git_error(format!("no git repository found at {root}"))
        } else {
            ChinuuErrorDto::from(err)
        }
    })?;
    let workdir = repository.workdir().ok_or_else(|| {
        git_error(format!(
            "no git repository found at {root}: repository has no working directory"
        ))
    })?;
    let canonical_root = std::fs::canonicalize(root)
        .map_err(|err| git_error(format!("failed to resolve {root}: {err}")))?;
    let canonical_workdir = std::fs::canonicalize(workdir)
        .map_err(|err| git_error(format!("failed to resolve {}: {err}", workdir.display())))?;
    if !canonical_root.starts_with(&canonical_workdir) {
        return Err(git_error(format!("no git repository found at {root}")));
    }
    Ok((repository, canonical_workdir))
}

#[tauri::command]
pub fn git_status(root: String) -> Result<Vec<GitStatusEntry>, ChinuuErrorDto> {
    let (repository, workdir) = open_repository(&root)?;

    let mut options = StatusOptions::new();
    options
        .include_untracked(true)
        .recurse_untracked_dirs(true)
        .include_ignored(false)
        .include_unmodified(false)
        .renames_head_to_index(true)
        .renames_index_to_workdir(true);

    let statuses = repository.statuses(Some(&mut options))?;
    let mut entries = Vec::new();
    for entry in statuses.iter() {
        let path = status_entry_path(&entry)?;
        let abs_path = workdir.join(&path);
        let status = entry.status();
        entries.push(GitStatusEntry {
            path,
            abs_path: abs_path.to_string_lossy().into_owned(),
            status: status_label(status).to_string(),
            staged: status.intersects(
                Status::INDEX_NEW
                    | Status::INDEX_MODIFIED
                    | Status::INDEX_DELETED
                    | Status::INDEX_RENAMED
                    | Status::INDEX_TYPECHANGE,
            ),
            unstaged: status.intersects(
                Status::WT_NEW
                    | Status::WT_MODIFIED
                    | Status::WT_DELETED
                    | Status::WT_RENAMED
                    | Status::WT_TYPECHANGE
                    | Status::WT_UNREADABLE,
            ),
        });
    }
    Ok(entries)
}

#[tauri::command]
pub fn stage_paths(root: String, paths: Vec<String>) -> Result<(), ChinuuErrorDto> {
    let (repository, workdir) = open_repository(&root)?;
    let mut index = repository.index()?;
    for path in &paths {
        let relative = std::path::Path::new(path);
        if !workdir.join(relative).exists() {
            if index.get_path(relative, 0).is_some() {
                index.remove_path(relative).map_err(|err| {
                    git_error(format!(
                        "failed to stage deletion {path}: {}",
                        err.message()
                    ))
                })?;
                continue;
            }
            return Err(git_error(format!("path does not exist: {path}")));
        }
        index
            .add_path(relative)
            .map_err(|err| git_error(format!("failed to stage {path}: {}", err.message())))?;
    }
    index.write()?;
    Ok(())
}

#[tauri::command]
pub fn unstage_paths(root: String, paths: Vec<String>) -> Result<(), ChinuuErrorDto> {
    let (repository, _workdir) = open_repository(&root)?;
    match repository.head() {
        Ok(head) => {
            let target = head.peel_to_commit()?.into_object();
            repository.reset_default(Some(&target), paths.iter().map(String::as_str))?;
        }
        Err(err) if err.code() == ErrorCode::UnbornBranch => {
            let mut index = repository.index()?;
            for path in &paths {
                let relative = std::path::Path::new(path);
                if index.get_path(relative, 0).is_some() {
                    index.remove_path(relative)?;
                }
            }
            index.write()?;
        }
        Err(err) => return Err(ChinuuErrorDto::from(err)),
    }
    Ok(())
}

#[tauri::command]
pub fn discard_changes(root: String, path: String) -> Result<(), ChinuuErrorDto> {
    let (repository, workdir) = open_repository(&root)?;
    let relative = std::path::Path::new(&path);
    if relative.is_absolute()
        || relative
            .components()
            .any(|component| matches!(component, std::path::Component::ParentDir))
    {
        return Err(git_error(format!("path escapes repository: {path}")));
    }
    let status = repository.status_file(relative).map_err(|err| {
        git_error(format!(
            "failed to read status for {path}: {}",
            err.message()
        ))
    })?;
    let index = repository.index()?;
    if status.contains(Status::WT_NEW) || index.get_path(relative, 0).is_none() {
        let target = workdir.join(relative);
        match std::fs::remove_file(&target) {
            Ok(()) => return Ok(()),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(err) => return Err(ChinuuErrorDto::from(ChinuuFileIoError::io(&target, err))),
        }
    }
    let mut checkout = CheckoutBuilder::new();
    checkout.path(path).force();
    repository.checkout_index(None, Some(&mut checkout))?;
    Ok(())
}

fn commit_identity(repository: &Repository) -> Result<(String, String), ChinuuErrorDto> {
    let config = repository.config()?;
    let name = config
        .get_string("user.name")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let email = config
        .get_string("user.email")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    match (name, email) {
        (Some(name), Some(email)) => Ok((name, email)),
        _ => Err(git_error(
            "git user identity is not configured: set user.name and user.email before committing"
                .to_string(),
        )),
    }
}

#[tauri::command]
pub fn commit(root: String, message: String) -> Result<String, ChinuuErrorDto> {
    let message = message.trim();
    if message.is_empty() {
        return Err(git_error("commit message cannot be empty".to_string()));
    }
    let (repository, _workdir) = open_repository(&root)?;
    let (name, email) = commit_identity(&repository)?;
    let signature = git2::Signature::now(&name, &email)?;

    let mut index = repository.index()?;
    let tree_id = index.write_tree()?;
    let parent_commit = match repository.head() {
        Ok(head) => Some(head.peel_to_commit()?),
        Err(err) if err.code() == ErrorCode::UnbornBranch => None,
        Err(err) => return Err(ChinuuErrorDto::from(err)),
    };
    match &parent_commit {
        Some(parent) if parent.tree()?.id() == tree_id => {
            return Err(git_error("no staged changes to commit".to_string()));
        }
        None if index.is_empty() => {
            return Err(git_error("no staged changes to commit".to_string()));
        }
        _ => {}
    }

    let tree = repository.find_tree(tree_id)?;
    let parents: Vec<git2::Commit<'_>> = parent_commit.into_iter().collect();
    let parent_refs: Vec<&git2::Commit<'_>> = parents.iter().collect();
    let commit_id = repository.commit(
        Some("HEAD"),
        &signature,
        &signature,
        message,
        &tree,
        &parent_refs,
    )?;
    let full_id = commit_id.to_string();
    Ok(full_id[..7].to_string())
}

struct BranchPushInfo {
    branch: String,
    remote: String,
    remote_branch: String,
    upstream_ref: String,
    local_oid: git2::Oid,
    ahead: usize,
    behind: usize,
}

fn current_branch_name(repository: &Repository) -> Option<String> {
    let head = repository.head().ok()?;
    if !head.is_branch() {
        return None;
    }
    head.shorthand().ok().map(str::to_string)
}

fn branch_push_info(repository: &Repository) -> Result<Option<BranchPushInfo>, ChinuuErrorDto> {
    let Some(branch_name) = current_branch_name(repository) else {
        return Ok(None);
    };
    let local_branch = repository
        .find_branch(&branch_name, git2::BranchType::Local)
        .map_err(|err| {
            git_error(format!(
                "failed to read branch {branch_name}: {}",
                err.message()
            ))
        })?;
    let upstream = match local_branch.upstream() {
        Ok(upstream) => upstream,
        Err(err) if err.code() == ErrorCode::NotFound => return Ok(None),
        Err(err) => {
            return Err(git_error(format!(
                "failed to read upstream for {branch_name}: {}",
                err.message()
            )))
        }
    };
    let upstream_ref = upstream.get();
    let upstream_ref_name = upstream_ref.name()?.to_string();
    let local_ref_name = format!("refs/heads/{branch_name}");
    let remote_buf = repository.branch_upstream_remote(&local_ref_name)?;
    let remote = remote_buf.as_str()?.to_string();
    let remote_prefix = format!("refs/remotes/{remote}/");
    let remote_branch = upstream_ref_name
        .strip_prefix(&remote_prefix)
        .unwrap_or(&branch_name)
        .to_string();
    let local_oid = local_branch
        .get()
        .target()
        .ok_or_else(|| git_error(format!("branch {branch_name} has no commit")))?;
    let upstream_oid = upstream_ref
        .target()
        .ok_or_else(|| git_error(format!("upstream branch {upstream_ref_name} has no commit")))?;
    let (ahead, behind) = repository.graph_ahead_behind(local_oid, upstream_oid)?;
    Ok(Some(BranchPushInfo {
        branch: branch_name,
        remote,
        remote_branch,
        upstream_ref: upstream_ref_name,
        local_oid,
        ahead,
        behind,
    }))
}

#[tauri::command]
pub fn git_push_state(root: String) -> Result<GitPushState, ChinuuErrorDto> {
    let (repository, _workdir) = open_repository(&root)?;
    let branch = current_branch_name(&repository);
    match branch_push_info(&repository)? {
        Some(info) => Ok(GitPushState {
            has_upstream: true,
            ahead: info.ahead,
            behind: info.behind,
            branch: Some(info.branch),
            remote: Some(info.remote),
        }),
        None => Ok(GitPushState {
            has_upstream: false,
            ahead: 0,
            behind: 0,
            branch,
            remote: None,
        }),
    }
}

#[tauri::command]
pub fn git_push(root: String) -> Result<String, ChinuuErrorDto> {
    let (repository, workdir) = open_repository(&root)?;
    let info = branch_push_info(&repository)?.ok_or_else(|| {
        git_error(
            "current branch has no upstream configured; set an upstream before pushing".to_string(),
        )
    })?;
    if info.ahead == 0 {
        return Ok("Everything up-to-date".to_string());
    }
    let refspec = format!(
        "refs/heads/{}:refs/heads/{}",
        info.branch, info.remote_branch
    );
    let output = std::process::Command::new("git")
        .arg("-C")
        .arg(&workdir)
        .arg("push")
        .arg(&info.remote)
        .arg(&refspec)
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .map_err(|err| git_error(format!("failed to run git push: {err}")))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let message = if !stderr.is_empty() {
            stderr
        } else if !stdout.is_empty() {
            stdout
        } else {
            format!("git push exited with {}", output.status)
        };
        return Err(git_error(message));
    }
    repository.reference(&info.upstream_ref, info.local_oid, true, "chinuu push")?;
    Ok(format!("Pushed {} to {}", info.branch, info.remote))
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use chinuu_core::fileio::types::FsNode;

    fn path_string(path: &std::path::Path) -> String {
        path.to_string_lossy().into_owned()
    }

    fn commit_all(repo: &Repository, message: &str) {
        let mut index = repo.index().unwrap();
        index
            .add_all(["*"], git2::IndexAddOption::DEFAULT, None)
            .unwrap();
        index.write().unwrap();
        let tree_id = index.write_tree().unwrap();
        let tree = repo.find_tree(tree_id).unwrap();
        let signature = git2::Signature::now("Chinuu Test", "test@chinuu.local").unwrap();
        let parents = match repo.head() {
            Ok(head) => vec![head.peel_to_commit().unwrap()],
            Err(_) => Vec::new(),
        };
        let parent_refs: Vec<&git2::Commit<'_>> = parents.iter().collect();
        repo.commit(
            Some("HEAD"),
            &signature,
            &signature,
            message,
            &tree,
            &parent_refs,
        )
        .unwrap();
    }

    fn status_for<'a>(entries: &'a [GitStatusEntry], path: &str) -> &'a GitStatusEntry {
        entries
            .iter()
            .find(|entry| entry.path == path)
            .unwrap_or_else(|| panic!("missing git status entry for {path}"))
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
    fn rename_note_renames_file() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("old.md");
        fs::write(&note, "hello").unwrap();

        let renamed = rename_note(path_string(&note), "new.md".to_string()).unwrap();

        assert!(!note.exists());
        assert_eq!(renamed.name, "new.md");
        assert_eq!(
            renamed.path,
            fs::canonicalize(dir.path().join("new.md")).unwrap()
        );
        assert_eq!(fs::read_to_string(&renamed.path).unwrap(), "hello");
    }

    #[test]
    fn create_and_rename_folder_commands() {
        let dir = tempfile::tempdir().unwrap();

        let folder = create_folder(path_string(dir.path()), "old".to_string()).unwrap();
        assert!(folder.path.is_dir());
        let renamed = rename_folder(path_string(&folder.path), "new".to_string()).unwrap();

        assert!(!folder.path.exists());
        assert_eq!(renamed.name, "new");
        assert!(renamed.path.is_dir());
    }

    #[test]
    fn delete_permanently_removes_file_and_folder() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "hello").unwrap();
        delete_permanently(path_string(&note), false).unwrap();
        assert!(!note.exists());

        let folder = create_folder(path_string(dir.path()), "gone".to_string()).unwrap();
        fs::write(folder.path.join("nested.md"), "x").unwrap();
        delete_permanently(path_string(&folder.path), true).unwrap();
        assert!(!folder.path.exists());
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
    fn move_folder_moves_directory_to_dest_dir() {
        let dir = tempfile::tempdir().unwrap();
        let source_dir = dir.path().join("source");
        let dest_dir = dir.path().join("dest");
        fs::create_dir_all(&source_dir).unwrap();
        fs::create_dir_all(&dest_dir).unwrap();
        let folder = source_dir.join("notes");
        fs::create_dir_all(&folder).unwrap();
        fs::write(folder.join("note.md"), "hello").unwrap();

        let moved = move_folder(path_string(&folder), path_string(&dest_dir)).unwrap();

        assert!(!folder.exists());
        assert_eq!(
            moved.path,
            fs::canonicalize(dest_dir.join("notes")).unwrap()
        );
        assert_eq!(
            fs::read_to_string(moved.path.join("note.md")).unwrap(),
            "hello"
        );
    }

    #[test]
    fn move_folder_rejects_descendant_destination() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join("notes");
        let child = folder.join("daily");
        fs::create_dir_all(&child).unwrap();

        let err = move_folder(path_string(&folder), path_string(&child)).unwrap_err();

        assert_eq!(err.kind, "invalid-move");
        assert!(folder.exists());
        assert!(child.exists());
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
    fn import_media_copies_image_into_note_media_folder() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "# note").unwrap();
        let external = dir.path().join("photo.jpg");
        let bytes = [0xff, 0xd8, 0xff, 0xe0];
        fs::write(&external, bytes).unwrap();

        let imported = import_media(path_string(&external), path_string(&note)).unwrap();

        let expected = fs::canonicalize(dir.path().join("media").join("photo.jpg")).unwrap();
        assert_eq!(imported.path, expected);
        assert_eq!(fs::read(&imported.path).unwrap(), bytes);
        assert!(external.exists());
    }

    #[test]
    fn import_media_avoids_overwriting_existing_media() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "# note").unwrap();
        let external = dir.path().join("photo.jpg");
        fs::write(&external, b"first").unwrap();

        let first = import_media(path_string(&external), path_string(&note)).unwrap();
        fs::write(&external, b"second").unwrap();
        let second = import_media(path_string(&external), path_string(&note)).unwrap();

        assert_eq!(first.name, "photo.jpg");
        assert_eq!(second.name, "photo-1.jpg");
        assert_eq!(fs::read(&first.path).unwrap(), b"first");
        assert_eq!(fs::read(&second.path).unwrap(), b"second");
    }

    #[test]
    fn import_media_rejects_missing_source() {
        let dir = tempfile::tempdir().unwrap();
        let note = dir.path().join("note.md");
        fs::write(&note, "# note").unwrap();

        let err = import_media(
            path_string(&dir.path().join("missing.png")),
            path_string(&note),
        )
        .unwrap_err();

        assert_eq!(err.kind, "io");
    }

    #[test]
    fn file_metadata_reads_image_without_decoding_text() {
        let dir = tempfile::tempdir().unwrap();
        let image = dir.path().join("photo.jpg");
        fs::write(&image, [0xff, 0xd8, 0xff, 0xe0]).unwrap();

        let file = file_metadata(path_string(&image)).unwrap();

        assert_eq!(file.name, "photo.jpg");
        assert_eq!(file.path, fs::canonicalize(&image).unwrap());
        assert_eq!(file.size, 4);
    }

    #[test]
    fn external_url_validation_accepts_browser_schemes() {
        assert!(is_external_url("https://example.com/path?q=1"));
        assert!(is_external_url("http://localhost:5173"));
        assert!(is_external_url("mailto:test@example.com"));
        assert!(is_external_url("tel:+123456789"));
        assert!(!is_external_url("javascript:alert(1)"));
        assert!(!is_external_url("file:///etc/passwd"));
        assert!(!is_external_url(""));
    }

    #[test]
    fn open_note_missing_file_maps_io_error() {
        let dir = tempfile::tempdir().unwrap();
        let missing = dir.path().join("missing.md");

        let err = open_note(path_string(&missing)).unwrap_err();

        assert_eq!(err.kind, "io");
        assert!(!err.message.is_empty());
    }

    #[test]
    fn git_status_reports_workdir_changes() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("modified.md"), "before").unwrap();
        fs::write(dir.path().join("deleted.md"), "delete me").unwrap();
        fs::write(dir.path().join("kept.md"), "unchanged").unwrap();
        commit_all(&repo, "initial");

        fs::write(dir.path().join("modified.md"), "after").unwrap();
        fs::remove_file(dir.path().join("deleted.md")).unwrap();
        fs::write(dir.path().join("untracked.md"), "new").unwrap();
        fs::create_dir_all(dir.path().join("nested")).unwrap();
        fs::write(dir.path().join("nested").join("deep.md"), "deep").unwrap();

        let entries = git_status(path_string(dir.path())).unwrap();

        assert_eq!(entries.len(), 4);
        let root = fs::canonicalize(dir.path()).unwrap();
        let modified = status_for(&entries, "modified.md");
        assert_eq!(modified.status, "modified");
        assert_eq!(modified.abs_path, path_string(&root.join("modified.md")));
        let deleted = status_for(&entries, "deleted.md");
        assert_eq!(deleted.status, "deleted");
        assert_eq!(deleted.abs_path, path_string(&root.join("deleted.md")));
        let untracked = status_for(&entries, "untracked.md");
        assert_eq!(untracked.status, "untracked");
        assert_eq!(untracked.abs_path, path_string(&root.join("untracked.md")));
        let nested = status_for(&entries, "nested/deep.md");
        assert_eq!(nested.status, "untracked");
        assert_eq!(
            nested.abs_path,
            path_string(&root.join("nested").join("deep.md"))
        );
    }

    #[test]
    fn git_status_reports_staged_changes_and_prefers_workdir() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("modified.md"), "one").unwrap();
        commit_all(&repo, "initial");

        fs::write(dir.path().join("added.md"), "new").unwrap();
        fs::write(dir.path().join("modified.md"), "two").unwrap();
        let mut index = repo.index().unwrap();
        index.add_path(std::path::Path::new("added.md")).unwrap();
        index.add_path(std::path::Path::new("modified.md")).unwrap();
        index.write().unwrap();

        let entries = git_status(path_string(dir.path())).unwrap();
        assert_eq!(status_for(&entries, "added.md").status, "added");
        assert_eq!(status_for(&entries, "modified.md").status, "staged");

        fs::write(dir.path().join("modified.md"), "three").unwrap();
        let entries = git_status(path_string(dir.path())).unwrap();
        assert_eq!(status_for(&entries, "modified.md").status, "modified");
    }

    #[test]
    fn git_status_reports_staged_rename() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("old.md"), "rename me").unwrap();
        commit_all(&repo, "initial");

        fs::rename(dir.path().join("old.md"), dir.path().join("new.md")).unwrap();
        let mut index = repo.index().unwrap();
        index.remove_path(std::path::Path::new("old.md")).unwrap();
        index.add_path(std::path::Path::new("new.md")).unwrap();
        index.write().unwrap();

        let entries = git_status(path_string(dir.path())).unwrap();
        let renamed = status_for(&entries, "new.md");
        assert_eq!(renamed.status, "renamed");
        assert_eq!(
            renamed.abs_path,
            path_string(&fs::canonicalize(dir.path()).unwrap().join("new.md"))
        );
    }

    #[test]
    fn git_status_from_subdirectory_reports_repo_relative_paths() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("top.md"), "one").unwrap();
        commit_all(&repo, "initial");

        fs::write(dir.path().join("top.md"), "two").unwrap();
        let subdir = dir.path().join("subdir");
        fs::create_dir_all(&subdir).unwrap();
        fs::write(subdir.join("inside.md"), "new").unwrap();

        let entries = git_status(path_string(&subdir)).unwrap();
        let root = fs::canonicalize(dir.path()).unwrap();

        assert_eq!(entries.len(), 2);
        let top = status_for(&entries, "top.md");
        assert_eq!(top.status, "modified");
        assert_eq!(top.abs_path, path_string(&root.join("top.md")));
        let inside = status_for(&entries, "subdir/inside.md");
        assert_eq!(inside.status, "untracked");
        assert_eq!(
            inside.abs_path,
            path_string(&root.join("subdir").join("inside.md"))
        );
    }

    fn configure_identity(repo: &Repository) {
        let mut config = repo.config().unwrap();
        config.set_str("user.name", "Chinuu Test").unwrap();
        config.set_str("user.email", "test@chinuu.local").unwrap();
    }

    fn configure_upstream(repo: &Repository, remote_dir: &std::path::Path) -> String {
        let branch = current_branch_name(repo).unwrap();
        let head_oid = repo.head().unwrap().target().unwrap();
        repo.remote("origin", &path_string(remote_dir)).unwrap();
        repo.reference(
            &format!("refs/remotes/origin/{branch}"),
            head_oid,
            true,
            "test upstream",
        )
        .unwrap();
        let mut config = repo.config().unwrap();
        config
            .set_str(&format!("branch.{branch}.remote"), "origin")
            .unwrap();
        config
            .set_str(
                &format!("branch.{branch}.merge"),
                &format!("refs/heads/{branch}"),
            )
            .unwrap();
        branch
    }

    #[test]
    fn stage_paths_stages_workdir_changes() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("modified.md"), "before").unwrap();
        commit_all(&repo, "initial");
        fs::write(dir.path().join("modified.md"), "after").unwrap();
        fs::write(dir.path().join("untracked.md"), "new").unwrap();

        stage_paths(
            path_string(dir.path()),
            vec!["modified.md".to_string(), "untracked.md".to_string()],
        )
        .unwrap();

        let entries = git_status(path_string(dir.path())).unwrap();
        let modified = status_for(&entries, "modified.md");
        assert_eq!(modified.status, "staged");
        assert!(modified.staged);
        assert!(!modified.unstaged);
        let untracked = status_for(&entries, "untracked.md");
        assert_eq!(untracked.status, "added");
        assert!(untracked.staged);
        assert!(!untracked.unstaged);
    }

    #[test]
    fn stage_paths_missing_path_errors() {
        let dir = tempfile::tempdir().unwrap();
        Repository::init(dir.path()).unwrap();

        let err = stage_paths(path_string(dir.path()), vec!["missing.md".to_string()]).unwrap_err();

        assert_eq!(err.kind, "git");
        assert!(
            err.message.contains("path does not exist"),
            "unexpected message: {}",
            err.message
        );
    }

    #[test]
    fn stage_paths_stages_deleted_tracked_file() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("gone.md"), "before").unwrap();
        commit_all(&repo, "initial");
        fs::remove_file(dir.path().join("gone.md")).unwrap();

        stage_paths(path_string(dir.path()), vec!["gone.md".to_string()]).unwrap();

        let entries = git_status(path_string(dir.path())).unwrap();
        let deleted = status_for(&entries, "gone.md");
        assert_eq!(deleted.status, "deleted");
        assert!(deleted.staged);
        assert!(!deleted.unstaged);
        let reopened = Repository::open(dir.path()).unwrap();
        let index = reopened.index().unwrap();
        assert!(index.get_path(std::path::Path::new("gone.md"), 0).is_none());
    }

    #[test]
    fn unstage_paths_restores_head_state() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("modified.md"), "before").unwrap();
        commit_all(&repo, "initial");
        fs::write(dir.path().join("modified.md"), "after").unwrap();
        fs::write(dir.path().join("added.md"), "new").unwrap();
        stage_paths(
            path_string(dir.path()),
            vec!["modified.md".to_string(), "added.md".to_string()],
        )
        .unwrap();

        unstage_paths(
            path_string(dir.path()),
            vec!["modified.md".to_string(), "added.md".to_string()],
        )
        .unwrap();

        let entries = git_status(path_string(dir.path())).unwrap();
        let modified = status_for(&entries, "modified.md");
        assert_eq!(modified.status, "modified");
        assert!(!modified.staged);
        assert!(modified.unstaged);
        let added = status_for(&entries, "added.md");
        assert_eq!(added.status, "untracked");
        assert!(!added.staged);
        assert!(added.unstaged);
    }

    #[test]
    fn unstage_paths_without_commits_removes_index_entries() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("new.md"), "new").unwrap();
        stage_paths(path_string(dir.path()), vec!["new.md".to_string()]).unwrap();

        unstage_paths(path_string(dir.path()), vec!["new.md".to_string()]).unwrap();

        let index = repo.index().unwrap();
        assert!(index.get_path(std::path::Path::new("new.md"), 0).is_none());
        let entries = git_status(path_string(dir.path())).unwrap();
        let added = status_for(&entries, "new.md");
        assert_eq!(added.status, "untracked");
        assert!(!added.staged);
        assert!(added.unstaged);
    }

    #[test]
    fn commit_creates_commit_with_message_and_short_id() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        configure_identity(&repo);
        fs::write(dir.path().join("note.md"), "hello").unwrap();
        stage_paths(path_string(dir.path()), vec!["note.md".to_string()]).unwrap();

        let short_id = commit(path_string(dir.path()), "initial commit".to_string()).unwrap();

        assert_eq!(short_id.len(), 7);
        let reopened = Repository::open(dir.path()).unwrap();
        let head = reopened.head().unwrap().peel_to_commit().unwrap();
        assert_eq!(head.message().unwrap(), "initial commit");
        assert!(head.id().to_string().starts_with(&short_id));
        assert_eq!(head.parent_count(), 0);
        let entries = git_status(path_string(dir.path())).unwrap();
        assert!(entries.is_empty());
    }

    #[test]
    fn commit_empty_message_errors() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        configure_identity(&repo);
        fs::write(dir.path().join("note.md"), "hello").unwrap();
        stage_paths(path_string(dir.path()), vec!["note.md".to_string()]).unwrap();

        let err = commit(path_string(dir.path()), "  \n ".to_string()).unwrap_err();

        assert_eq!(err.kind, "git");
        assert!(
            err.message.contains("empty"),
            "unexpected message: {}",
            err.message
        );
    }

    #[test]
    fn commit_without_identity_errors_with_guidance() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        {
            let mut config = repo.config().unwrap();
            config.set_str("user.name", "").unwrap();
            config.set_str("user.email", "").unwrap();
        }
        fs::write(dir.path().join("note.md"), "hello").unwrap();
        stage_paths(path_string(dir.path()), vec!["note.md".to_string()]).unwrap();

        let err = commit(path_string(dir.path()), "message".to_string()).unwrap_err();

        assert_eq!(err.kind, "git");
        assert!(
            err.message.contains("user.name") && err.message.contains("user.email"),
            "unexpected message: {}",
            err.message
        );
    }

    #[test]
    fn discard_changes_restores_tracked_modification() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("note.md"), "before").unwrap();
        commit_all(&repo, "initial");
        fs::write(dir.path().join("note.md"), "after").unwrap();

        discard_changes(path_string(dir.path()), "note.md".to_string()).unwrap();

        assert_eq!(
            fs::read_to_string(dir.path().join("note.md")).unwrap(),
            "before"
        );
    }

    #[test]
    fn discard_changes_restores_deleted_tracked_file() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("note.md"), "before").unwrap();
        commit_all(&repo, "initial");
        fs::remove_file(dir.path().join("note.md")).unwrap();

        discard_changes(path_string(dir.path()), "note.md".to_string()).unwrap();

        assert_eq!(
            fs::read_to_string(dir.path().join("note.md")).unwrap(),
            "before"
        );
    }

    #[test]
    fn discard_changes_deletes_untracked_file() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        fs::write(dir.path().join("tracked.md"), "tracked").unwrap();
        commit_all(&repo, "initial");
        fs::write(dir.path().join("untracked.md"), "new").unwrap();

        discard_changes(path_string(dir.path()), "untracked.md".to_string()).unwrap();

        assert!(!dir.path().join("untracked.md").exists());
        assert_eq!(
            fs::read_to_string(dir.path().join("tracked.md")).unwrap(),
            "tracked"
        );
    }

    #[test]
    fn git_status_outside_repository_returns_git_error() {
        let dir = tempfile::tempdir().unwrap();

        let err = git_status(path_string(dir.path())).unwrap_err();

        assert_eq!(err.kind, "git");
        assert!(
            err.message.contains("no git repository"),
            "unexpected message: {}",
            err.message
        );
    }

    #[test]
    fn git_push_state_reports_upstream_and_ahead_count() {
        let dir = tempfile::tempdir().unwrap();
        let remote_dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        configure_identity(&repo);
        Repository::init_bare(remote_dir.path()).unwrap();
        fs::write(dir.path().join("note.md"), "one").unwrap();
        commit_all(&repo, "initial");
        let branch = configure_upstream(&repo, remote_dir.path());

        let state = git_push_state(path_string(dir.path())).unwrap();
        assert!(state.has_upstream);
        assert_eq!(state.ahead, 0);
        assert_eq!(state.branch.as_deref(), Some(branch.as_str()));
        assert_eq!(state.remote.as_deref(), Some("origin"));

        fs::write(dir.path().join("note.md"), "two").unwrap();
        commit_all(&repo, "second");
        let state = git_push_state(path_string(dir.path())).unwrap();
        assert_eq!(state.ahead, 1);
    }

    #[test]
    fn git_push_pushes_current_branch_to_upstream() {
        let dir = tempfile::tempdir().unwrap();
        let remote_dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        configure_identity(&repo);
        let remote = Repository::init_bare(remote_dir.path()).unwrap();
        fs::write(dir.path().join("note.md"), "one").unwrap();
        commit_all(&repo, "initial");
        let branch = configure_upstream(&repo, remote_dir.path());
        fs::write(dir.path().join("note.md"), "two").unwrap();
        commit_all(&repo, "second");

        let message = git_push(path_string(dir.path())).unwrap();

        assert!(message.contains(&branch), "unexpected message: {message}");
        let head_oid = repo.head().unwrap().target().unwrap();
        let pushed = remote
            .find_reference(&format!("refs/heads/{branch}"))
            .unwrap()
            .target()
            .unwrap();
        assert_eq!(pushed, head_oid);
        let state = git_push_state(path_string(dir.path())).unwrap();
        assert_eq!(state.ahead, 0);
        assert_eq!(
            git_push(path_string(dir.path())).unwrap(),
            "Everything up-to-date"
        );
    }

    #[test]
    fn git_push_without_upstream_errors() {
        let dir = tempfile::tempdir().unwrap();
        let repo = Repository::init(dir.path()).unwrap();
        configure_identity(&repo);
        fs::write(dir.path().join("note.md"), "one").unwrap();
        commit_all(&repo, "initial");

        let state = git_push_state(path_string(dir.path())).unwrap();
        assert!(!state.has_upstream);
        let err = git_push(path_string(dir.path())).unwrap_err();
        assert_eq!(err.kind, "git");
        assert!(
            err.message.contains("upstream"),
            "unexpected message: {}",
            err.message
        );
    }
}
