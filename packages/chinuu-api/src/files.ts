import { invoke } from "@tauri-apps/api/core";
import type {
  ChinuuFile,
  ChinuuFolder,
  ChinuuFsIndex,
  ChinuuNoteContent,
  GitPushState,
  GitStatusEntry,
} from "./types";

export async function indexFolder(root: string): Promise<ChinuuFsIndex> {
  return invoke<ChinuuFsIndex>("index_folder", { root });
}

export async function openNote(path: string): Promise<ChinuuNoteContent> {
  return invoke<ChinuuNoteContent>("open_note", { path });
}

export async function fileMetadata(path: string): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("file_metadata", { path });
}

export async function folderExists(path: string): Promise<boolean> {
  return invoke<boolean>("folder_exists", { path });
}

export async function saveNote(
  path: string,
  content: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("save_note", { path, content });
}

export async function createNote(
  dir: string,
  filename: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("create_note", { dir, filename });
}

export async function deleteNote(path: string): Promise<void> {
  return invoke<void>("delete_note", { path });
}

export async function moveNote(
  path: string,
  destDir: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("move_note", { path, destDir });
}

export async function moveFolder(
  path: string,
  destDir: string,
): Promise<ChinuuFolder> {
  return invoke<ChinuuFolder>("move_folder", { path, destDir });
}

export async function copyNote(
  path: string,
  destDir: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("copy_note", { path, destDir });
}

export async function renameNote(
  path: string,
  newName: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("rename_note", { path, newName });
}

export async function createFolder(
  dir: string,
  name: string,
): Promise<ChinuuFolder> {
  return invoke<ChinuuFolder>("create_folder", { dir, name });
}

export async function importMedia(
  source: string,
  notePath: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("import_media", { source, notePath });
}

export async function renameFolder(
  path: string,
  newName: string,
): Promise<ChinuuFolder> {
  return invoke<ChinuuFolder>("rename_folder", { path, newName });
}

export async function trashPath(
  path: string,
  isFolder: boolean,
): Promise<void> {
  return invoke<void>("trash_path", { path, isFolder });
}

export async function deletePermanently(
  path: string,
  isFolder: boolean,
): Promise<void> {
  return invoke<void>("delete_permanently", { path, isFolder });
}

export async function gitStatus(root: string): Promise<GitStatusEntry[]> {
  return invoke<GitStatusEntry[]>("git_status", { root });
}

export async function gitPushState(root: string): Promise<GitPushState> {
  return invoke<GitPushState>("git_push_state", { root });
}

export async function pushChanges(root: string): Promise<string> {
  return invoke<string>("git_push", { root });
}

export async function stagePaths(root: string, paths: string[]): Promise<void> {
  return invoke<void>("stage_paths", { root, paths });
}

export async function unstagePaths(
  root: string,
  paths: string[],
): Promise<void> {
  return invoke<void>("unstage_paths", { root, paths });
}

export async function discardChanges(
  root: string,
  path: string,
): Promise<void> {
  return invoke<void>("discard_changes", { root, path });
}

export async function commitChanges(
  root: string,
  message: string,
): Promise<string> {
  return invoke<string>("commit", { root, message });
}
