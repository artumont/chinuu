import type { TreeDragEntry } from "./treeDrag";

class TreeDragStore {
  entry = $state<TreeDragEntry | null>(null);

  start(entry: TreeDragEntry) {
    this.entry = entry;
  }

  end() {
    this.entry = null;
  }
}

export const treeDrag = new TreeDragStore();
