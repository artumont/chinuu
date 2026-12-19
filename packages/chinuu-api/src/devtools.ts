import { invoke } from "@tauri-apps/api/core";

export async function openDevtools(): Promise<void> {
  return invoke<void>("open_devtools");
}
