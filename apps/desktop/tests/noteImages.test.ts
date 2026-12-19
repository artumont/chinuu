/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import { resolveNoteImagePath } from "../src/lib/noteImages.ts";

void test("resolves a relative image beside the note", () => {
  assert.equal(
    resolveNoteImagePath("/vault/notes/note.md", "img.png"),
    "/vault/notes/img.png",
  );
  assert.equal(
    resolveNoteImagePath("/vault/notes/note.md", "../media/img.png"),
    "/vault/media/img.png",
  );
});

void test("falls back to the note's media folder when the direct path is missing", () => {
  const note = "/vault/notes/note.md";
  const mediaImage = "/vault/notes/media/img-bent_rows.jpg";
  const exists = (path: string) => path === mediaImage;

  assert.equal(
    resolveNoteImagePath(note, "img-bent_rows.jpg", { exists }),
    mediaImage,
  );
});

void test("prefers a note-relative image when both candidates exist", () => {
  const note = "/vault/notes/note.md";
  const direct = "/vault/notes/img.png";
  const media = "/vault/notes/media/img.png";
  const exists = (path: string) => path === direct || path === media;

  assert.equal(resolveNoteImagePath(note, "img.png", { exists }), direct);
});

void test("returns the direct path when neither candidate exists", () => {
  assert.equal(
    resolveNoteImagePath("/vault/notes/note.md", "missing.png", {
      exists: () => false,
    }),
    "/vault/notes/missing.png",
  );
});

void test("resolves the media folder on Windows paths", () => {
  const note = "C:\\vault\\notes\\note.md";
  const mediaImage = "C:\\vault\\notes\\media\\img.png";

  assert.equal(
    resolveNoteImagePath(note, "img.png", {
      exists: (path) => path === mediaImage,
    }),
    mediaImage,
  );
});

void test("leaves absolute destinations and missing note paths alone", () => {
  assert.equal(
    resolveNoteImagePath("/vault/notes/note.md", "/images/logo.png"),
    "/images/logo.png",
  );
  assert.equal(resolveNoteImagePath(null, "img.png"), null);
});
