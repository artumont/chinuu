import { invoke } from "@tauri-apps/api/core";

export async function openDevtools(): Promise<void> {
  return invoke<void>("open_devtools");
}

export async function openExternalUrl(url: string): Promise<void> {
  return invoke<void>("open_external_url", { url });
}
