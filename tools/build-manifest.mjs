// شغّله قبل كل push:  node tools/build-manifest.mjs
// 1) بيعمل assets-manifest.json (بصمة لكل صورة)
// 2) بيحدّث رقم نسخة الكود جوه sw.js لوحده (لو الكود اتغير)
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = join(import.meta.dirname, "..");
const hash = buf => createHash("sha1").update(buf).digest("hex").slice(0, 10);
const IMG = /\.(png|jpe?g|webp|gif|svg|ico)$/i;

function walk(dir, test, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, test, out);
    else if (test(p)) out.push(p);
  }
  return out;
}
const rel = p => relative(root, p).split(sep).join("/");

/* 1) الصور */
const imageFiles = [...walk(join(root, "assets"), p => IMG.test(p)),
  ...["Background.jpg", "Icon.png"].map(f => join(root, f)).filter(existsSync)].sort();
const files = {};
const sizes = {};
let bytes = 0;
for (const p of imageFiles) {
  const buf = readFileSync(p);
  files[rel(p)] = hash(buf);
  sizes[rel(p)] = buf.length;
  bytes += buf.length;
}
writeFileSync(join(root, "assets-manifest.json"),
  JSON.stringify({ count: imageFiles.length, bytes, files, sizes }, null, 0) + "\n");

/* 2) نسخة الكود */
const codeFiles = [join(root, "index.html"), join(root, "manifest.webmanifest"),
  ...walk(join(root, "css"), () => true), ...walk(join(root, "js"), () => true),
  ...walk(join(root, "data"), () => true), ...walk(join(root, "packs"), () => true)].sort();
const h = createHash("sha1");
for (const p of codeFiles) { h.update(rel(p)); h.update(readFileSync(p)); }
const version = h.digest("hex").slice(0, 8);
const swPath = join(root, "sw.js");
const sw = readFileSync(swPath, "utf8");
const next = sw.replace(/const SHELL_VERSION = "[^"]*";/, `const SHELL_VERSION = "${version}";`);
if (next === sw && !sw.includes(`"${version}"`)) { console.error("مش لاقي سطر SHELL_VERSION في sw.js"); process.exit(1); }
writeFileSync(swPath, next);

console.log(`صور: ${imageFiles.length} (${(bytes / 1048576).toFixed(1)} MB)`);
console.log(`نسخة الكود: ${version}`);
