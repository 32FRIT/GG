// شغّله قبل كل push:  node tools/build-manifest.mjs
// 1) بيعمل assets-manifest.json (بصمة لكل صورة)
// 2) بيحدّث رقم نسخة الكود جوه sw.js لوحده (لو الكود اتغير)
// 3) بيكتب ليستة ملفات js/ جوه sw.js من الملفات اللي موجودة فعلاً — مفيش ليستة يدوية تاني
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

/* 0) فحص سريع قبل أي كتابة: sw.js لازم يكون نضيف (مفيش علامات تعارض merge) */
const swPath = join(root, "sw.js");
const swRaw = readFileSync(swPath, "utf8");
const conflict = swRaw.split("\n")
  .map((line, i) => ({ line: line.trim(), n: i + 1 }))
  .filter(x => x.line.startsWith("<<<<<<<") || x.line.startsWith(">>>>>>>") ||
    x.line === "=======" || /^\|\|\|\|\|\|\|/.test(x.line));
if (conflict.length) {
  console.error("\u2717 sw.js فيه علامات تعارض merge في السطور: " +
    conflict.map(c => c.n).join(", "));
  console.error("  صلّح التعارض (أو استرجع نسخة نضيفة) وشغّل السكربت تاني. مفيش أي حاجة اتكتبت.");
  process.exit(1);
}

/* 1) الصور */
/* assets/player-photos هي أرشيف صور المصدر اللي الكروت اتقصت منها — مش بتتعرض في أي
   شاشة، فمش لازم تتنزّل مع اللعبة (٥.٣ ميجا على كل لاعب). مستبعدة من المانيفست. */
const imageFiles = [...walk(join(root, "assets"), p => IMG.test(p)),
  ...["Background.jpg", "Icon.png"].map(f => join(root, f)).filter(existsSync)]
  .filter(p => !rel(p).startsWith("assets/player-photos/")).sort();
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
const codeFiles = [join(root, "game.html"), join(root, "index.html"), join(root, "about.html"), join(root, "download.html"), join(root, "manifest.webmanifest"),
  ...walk(join(root, "css"), () => true), ...walk(join(root, "js"), () => true),
  ...walk(join(root, "data"), () => true), ...walk(join(root, "packs"), () => true)].sort();
const h = createHash("sha1");
for (const p of codeFiles) { h.update(rel(p)); h.update(readFileSync(p)); }
const version = h.digest("hex").slice(0, 8);

const sw = swRaw;

/* 2ب) SHELL_VERSION — بنغيّر سطر التعريف بس (أول سطر بيبدأ بـ const SHELL_VERSION) */
const VERSION_LINE = /^const SHELL_VERSION = "[^"]*";$/m;
if (!VERSION_LINE.test(sw)) {
  console.error('✗ مش لاقي سطر const SHELL_VERSION = "…"; في أول السطر جوه sw.js');
  process.exit(1);
}
let next = sw.replace(VERSION_LINE, `const SHELL_VERSION = "${version}";`);

/* 2ج) ليستة js/ جوه SHELL من الملفات اللي في js/ فعلاً */
const jsFiles = walk(join(root, "js"), p => /\.m?js$/i.test(p)).map(p => "./" + rel(p)).sort();
if (!jsFiles.length) {
  console.error("✗ مفيش أي ملفات في js/ — مش هكتب ليستة فاضية في sw.js");
  process.exit(1);
}
const SHELL_BLOCK = /const SHELL = \[([\s\S]*?)\n\];/;
const block = next.match(SHELL_BLOCK);
if (!block) {
  console.error("✗ مش لاقي const SHELL = [ … ]; في sw.js");
  process.exit(1);
}
const entries = block[1].split("\n")
  .map(line => line.trim().replace(/,$/, ""))
  .filter(line => /^".*"$/.test(line))
  .map(line => line.slice(1, -1));
const isJs = e => e.startsWith("./js/");
const firstJs = entries.findIndex(isJs);
const kept = entries.filter(e => !isJs(e));
const insertAt = firstJs === -1 ? kept.length : Math.min(firstJs, kept.length);
const merged = [...kept.slice(0, insertAt), ...jsFiles, ...kept.slice(insertAt)];
const rendered = "const SHELL = [\n" +
  merged.map((e, i) => `  "${e}"${i === merged.length - 1 ? "" : ","}`).join("\n") +
  "\n];";
next = next.replace(SHELL_BLOCK, rendered);

if (next !== sw) writeFileSync(swPath, next);

console.log(`صور: ${imageFiles.length} (${(bytes / 1048576).toFixed(1)} MB)`);
console.log(`نسخة الكود: ${version}`);
console.log(`ملفات js في الـ shell: ${jsFiles.length}`);
