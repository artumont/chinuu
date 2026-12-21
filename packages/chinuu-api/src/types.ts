export interface ChinuuFile {
  id: string;
  name: string;
  path: string;
  size: number;
}

export interface ChinuuFolder {
  id: string;
  name: string;
  path: string;
  children: ChinuuFile[];
}

export type ChinuuFsNode = { File: ChinuuFile } | { Folder: ChinuuFolder };

export interface ChinuuFsIndex {
  rootPath: string;
  flatIndex: Record<string, ChinuuFsNode>;
}

export interface ChinuuError {
  kind: string;
  message: string;
}

export interface ChinuuNoteContent {
  file: ChinuuFile;
  content: string;
}

export interface GitStatusEntry {
  path: string;
  absPath: string;
  status: string;
  staged: boolean;
  unstaged: boolean;
}

export interface GitPushState {
  hasUpstream: boolean;
  ahead: number;
  behind: number;
  branch: string | null;
  remote: string | null;
}
