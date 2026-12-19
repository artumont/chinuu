import FileTree from "./FileTree.svelte";
import GitPanel from "./GitPanel.svelte";
import FileManager from "./FileManager.svelte";
import { layout, registerPanel } from "./layout.svelte.ts";

registerPanel({
  id: "files",
  title: "Files",
  component: FileTree,
  iconId: "folder",
});

registerPanel({
  id: "git",
  title: "Git",
  component: GitPanel,
  iconId: "git-branch",
});

registerPanel({
  id: "manager",
  title: "Manager",
  component: FileManager,
  iconId: "layout",
});

layout.restore();
