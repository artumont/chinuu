import { invoke } from "@tauri-apps/api/core";
import type { ChinuuFile, ChinuuFsIndex, ChinuuNoteContent } from "./types";

export async function indexFolder(root: string): Promise<ChinuuFsIndex> {
  return invoke<ChinuuFsIndex>("index_folder", { root });
}

export async function openNote(path: string): Promise<ChinuuNoteContent> {
  return invoke<ChinuuNoteContent>("open_note", { path });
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

export async function copyNote(
  path: string,
  destDir: string,
): Promise<ChinuuFile> {
  return invoke<ChinuuFile>("copy_note", { path, destDir });
}
