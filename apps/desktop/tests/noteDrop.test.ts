/// <reference types="node" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeMarkdownPath,
  dropPointToCss,
  encodeMarkdownPath,
  formatFileReference,
  formatImageEmbed,
  isPathInside,
  noteReferencePath,
  relativePathBetween,
  shouldImportImage,
} from "../src/lib/noteDrop.ts";

void test("formats a dropped image as a wiki embed", () => {
  assert.equal(formatImageEmbed("media/photo.png"), "![[media/photo.png]]");
  assert.equal(
    formatImageEmbed("media/my photo.jpg"),
    "![[media/my photo.jpg]]",
  );
});

void test("falls back to a markdown image when a name cannot be a wiki embed", () => {
  assert.equal(formatImageEmbed("media/a|b.png"), "![ab.png](media/a%7Cb.png)");
});

void test("formats another dropped file as a markdown reference link", () => {
  assert.equal(
    formatFileReference("report.pdf", "docs/report.pdf"),
    "[report.pdf](docs/report.pdf)",
  );
  assert.equal(
    formatFileReference("my report.pdf", "docs/my report.pdf"),
    "[my report.pdf](docs/my%20report.pdf)",
  );
});

void test("encodes and decodes path segments for markdown destinations", () => {
  const encoded = encodeMarkdownPath("C:\\Users\\me\\my file (1).pdf");
  assert.equal(encoded, "C%3A/Users/me/my%20file%20%281%29.pdf");
  assert.equal(decodeMarkdownPath(encoded), "C:/Users/me/my file (1).pdf");
  assert.equal(encodeMarkdownPath("docs/a).pdf"), "docs/a%29.pdf");
});

void test("decoding leaves a malformed percent sequence alone", () => {
  assert.equal(decodeMarkdownPath("media/100%.png"), "media/100%.png");
});

void test("computes relative paths inside a workspace and across folders", () => {
  assert.equal(
    relativePathBetween("/vault/notes", "/vault/assets/pic.png"),
    "../assets/pic.png",
  );
  assert.equal(
    relativePathBetween("C:\\vault\\notes", "C:\\vault\\assets\\pic.png"),
    "../assets/pic.png",
  );
  assert.equal(
    relativePathBetween("C:\\vault\\notes", "D:\\assets\\pic.png"),
    null,
  );
});

void test("detects paths inside a root without matching sibling prefixes", () => {
  assert.equal(isPathInside("/vault", "/vault/assets/pic.png"), true);
  assert.equal(isPathInside("/vault", "/vault-other/pic.png"), false);
  assert.equal(isPathInside("/vault", "/vault"), false);
  assert.equal(isPathInside("C:\\vault", "c:\\VAULT\\media\\pic.png"), true);
});

void test("imports external images but references workspace images in place", () => {
  const note = "/vault/notes/note.md";
  assert.equal(shouldImportImage("/tmp/photo.png", note, "/vault"), true);
  assert.equal(
    shouldImportImage("/vault/assets/photo.png", note, "/vault"),
    false,
  );
  assert.equal(
    shouldImportImage("/vault/notes/media/photo.png", note, "/vault"),
    false,
  );
  assert.equal(shouldImportImage("/vault/notes/photo.png", note, null), false);
});

void test("references files relative inside the workspace and absolute outside", () => {
  const note = "/vault/notes/note.md";
  assert.equal(
    noteReferencePath(note, "/vault/assets/pic.png", "/vault"),
    "../assets/pic.png",
  );
  assert.equal(
    noteReferencePath(note, "/vault/notes/media/pic.png", "/vault"),
    "media/pic.png",
  );
  assert.equal(
    noteReferencePath(note, "/tmp/report.pdf", "/vault"),
    "/tmp/report.pdf",
  );
  assert.equal(
    noteReferencePath(
      "C:\\vault\\notes\\note.md",
      "D:\\other\\a.pdf",
      "C:\\vault",
    ),
    "D:\\other\\a.pdf",
  );
});

void test("converts physical drop coordinates into CSS pixels", () => {
  assert.deepEqual(dropPointToCss({ x: 200, y: 100 }, 2), { x: 100, y: 50 });
  assert.deepEqual(dropPointToCss({ x: 200, y: 100 }, 0), {
    x: 200,
    y: 100,
  });
});
