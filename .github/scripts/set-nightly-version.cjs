const fs = require("fs");

const version = process.env.VERSION;
if (!version) throw new Error("VERSION is required");

for (const file of [
  "apps/desktop/package.json",
  "apps/desktop/src-tauri/tauri.conf.json",
]) {
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  json.version = version;
  fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
}

const cargoPath = "apps/desktop/src-tauri/Cargo.toml";
const cargo = fs.readFileSync(cargoPath, "utf8");
const nextCargo = cargo.replace(
  /^version\s*=\s*"[^"]+"/m,
  `version = "${version}"`,
);
if (nextCargo === cargo) throw new Error("Cargo.toml version not found");
fs.writeFileSync(cargoPath, nextCargo);

const lockPath = "Cargo.lock";
const lock = fs.readFileSync(lockPath, "utf8");
const eol = lock.includes("\r\n") ? "\r\n" : "\n";
const lines = lock.split(/\r?\n/);
let inDesktop = false;
let updated = false;
for (let i = 0; i < lines.length; i++) {
  if (lines[i] === 'name = "chinuu-desktop"') {
    inDesktop = true;
  } else if (inDesktop && lines[i].startsWith('version = "')) {
    lines[i] = `version = "${version}"`;
    updated = true;
    break;
  } else if (lines[i].startsWith("[[")) {
    inDesktop = false;
  }
}
if (!updated) throw new Error("Cargo.lock chinuu-desktop version not found");
fs.writeFileSync(lockPath, lines.join(eol));
