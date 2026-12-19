import FileTree from "./FileTree.svelte";
import GitPanel from "./GitPanel.svelte";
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

layout.restore();
