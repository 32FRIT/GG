#!/usr/bin/env node
/**
 * tools/rebuild-cards.mjs
 * ---------------------------------------------------------------------------
 * بيعيد توليد كروت GG اللي بياناتها في data/custom-players.js اتغيرت بس.
 *
 * الفكرة: الكارت صورة webp نهائية (700×854) فيها كل حاجة محروقة. أي تعديل في
 * الداتا مش بيبان على الكارت. السكريبت ده بيحسب بصمة لكل لاعب من كل حاجة
 * بتأثر على شكل الكارت، ويقارنها بالبصمة المحفوظة في data/card-fingerprints.json،
 * ويعيد توليد الكروت اللي بصمتها اتغيرت بس — بنفس كود الرسم اللي في
 * tools/card-maker.html (بيتفتح في Chrome مخفي وبيتنادى منه drawCard والتصدير
 * نفسه، مفيش أي إعادة كتابة للرسم هنا).
 *
 * لازم صورة اللاعب عشان يعيد التوليد (الصورة مش موجودة جوه الكارت النهائي):
 *   assets/player-photos/<نفس اسم ملف الكارت>.webp  (أو png / jpg)
 *   أو data/card-specs.json:  { "<اسم ملف الكارت>": { "photo": "...", "zoom": 50, "photoX": 50, "photoY": 35 } }
 *   أو --photo "اسم اللاعب=/path/photo.png"
 * اللاعب اللي مفيش له صورة بيتخطى ويتقال عليه في الملخص — كارتّه ما بيتلمسش.
 *
 * الاستخدام:
 *   node tools/rebuild-cards.mjs --seed          # أول مرة: يبصم الكروت الحالية زي ما هي
 *   node tools/rebuild-cards.mjs --dry-run       # يقول هيعمل إيه من غير ما يكتب
 *   node tools/rebuild-cards.mjs                 # يعيد توليد اللي اتغير
 *   node tools/rebuild-cards.mjs --only gattuso  # لاعب واحد بس
 *   node tools/rebuild-cards.mjs --render-check "Gennaro Gattuso"  # يرسم للمقارنة من غير ما يكتب
 * ---------------------------------------------------------------------------
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, renameSync, statSync } from "node:fs";
import { join, resolve, dirname, basename, extname } from "node:path";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import vm from "node:vm";

const root = join(import.meta.dirname, "..");
const argv = process.argv.slice(2);
const has = name => argv.includes(`--${name}`);
const value = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  if (index < 0) return fallback;
  const next = argv[index + 1];
  return next && !next.startsWith("--") ? next : fallback;
};
const values = name => argv.reduce((out, arg, index) => {
  if (arg === `--${name}` && argv[index + 1]) out.push(argv[index + 1]);
  return out;
}, []);

/* الكارت ميكر مش في الريبو العام. لازم نسخة محلية منه: */
const MAKER_EXPLICIT = value("maker", "") || process.env.GG_CARD_MAKER || "";
const MAKER_CANDIDATES = [
  MAKER_EXPLICIT,
  join(root, "tools/card-maker.html"),
  join(root, "..", "card-maker.html"),
  join(root, "..", "GG-private", "card-maker.html")
].filter(Boolean);
const MAKER = MAKER_CANDIDATES.find(candidate => { try { return existsSync(resolve(candidate)); } catch (error) { return false; } });
/* لو المسار اتحدد صريح ومش موجود، نقف بدل ما نستخدم ملف تاني بالغلط */
const MAKER_BAD = MAKER_EXPLICIT && !existsSync(resolve(MAKER_EXPLICIT)) ? MAKER_EXPLICIT : null;

const PLAYERS_FILE = join(root, "data/custom-players.js");
const FINGERPRINTS_FILE = join(root, "data/card-fingerprints.json");
const SPECS_FILE = join(root, "data/card-specs.json");
const PHOTO_DIR = resolve(root, value("photos", "assets/player-photos"));
const DRY = has("dry-run");
const SEED = has("seed");
const FORCE = has("force");
const JSON_OUT = has("json");
const ONLY = (value("only", "") || "").trim().toLowerCase();
const CHECK = (value("render-check", "") || "").trim().toLowerCase();
const CARD_W = 700, CARD_H = 854;

/* ---------- قراءة الداتا ---------- */
function readPlayers() {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(PLAYERS_FILE, "utf8"), sandbox, { filename: PLAYERS_FILE });
  const list = sandbox.window.GG_CUSTOM_PLAYERS;
  if (!Array.isArray(list)) throw new Error("مش لاقي window.GG_CUSTOM_PLAYERS في data/custom-players.js");
  return list;
}
function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  try { return JSON.parse(readFileSync(file, "utf8")); } catch (error) { throw new Error(`${basename(file)} مش JSON صالح: ${error.message}`); }
}

/* ---------- البصمة: كل حاجة بتأثر على شكل الكارت ---------- */
const VISUAL_FIELDS = ["n", "r", "role", "alt", "club", "league", "nat", "rarity", "isIcon", "era", "statColor"];
function canonical(item) {
  if (Array.isArray(item)) return `[${item.map(canonical).join(",")}]`;
  if (item && typeof item === "object") {
    return `{${Object.keys(item).sort().map(key => `${JSON.stringify(key)}:${canonical(item[key])}`).join(",")}}`;
  }
  return JSON.stringify(item === undefined ? null : item);
}
function fingerprint(player, frame) {
  const data = {};
  for (const field of VISUAL_FIELDS) data[field] = player[field] === undefined ? null : player[field];
  data.stats = player.stats || null;
  data.frame = frame;
  return createHash("sha1").update(canonical(data)).digest("hex").slice(0, 16);
}
const cardKey = player => basename(String(player.art || "")).replace(/\.webp$/i, "");
const cardPath = player => resolve(root, String(player.art || ""));

/* ---------- إعدادات القص (zoom / تحريك أفقي / رأسي) ---------- */
function numberOr(...candidates) {
  for (const candidate of candidates) {
    const n = Number(candidate);
    if (candidate !== undefined && candidate !== null && candidate !== "" && Number.isFinite(n)) return n;
  }
  return undefined;
}
function frameFor(player, spec) {
  const fromPlayer = player.frame || {};
  const fromSpec = (spec && (spec.frame || spec)) || {};
  return {
    zoom: numberOr(fromPlayer.zoom, fromSpec.zoom, 50),
    photoX: numberOr(fromPlayer.x, fromPlayer.photoX, fromSpec.x, fromSpec.photoX, 50),
    photoY: numberOr(fromPlayer.y, fromPlayer.photoY, fromSpec.y, fromSpec.photoY, 35)
  };
}

/* ---------- صورة اللاعب ---------- */
const PHOTO_EXTS = ["webp", "png", "jpg", "jpeg"];
function photoFor(player, spec) {
  const key = cardKey(player).toLowerCase();
  const name = String(player.n || "").trim().toLowerCase();
  const candidates = [];
  for (const entry of values("photo")) {
    const at = entry.lastIndexOf("=");
    if (at < 0) continue;
    const label = entry.slice(0, at).trim().toLowerCase();
    if (label === key || label === name) candidates.push(resolve(root, entry.slice(at + 1).trim()));
  }
  if (spec && spec.photo) candidates.push(resolve(root, spec.photo));
  for (const ext of PHOTO_EXTS) {
    candidates.push(join(PHOTO_DIR, `${cardKey(player)}.${ext}`));
    candidates.push(join(PHOTO_DIR, `${cardKey(player)}-photo.${ext}`));
  }
  return candidates.find(candidate => existsSync(candidate)) || null;
}

/* ---------- سيرفر محلي صغير (عشان الصفحة تقرا الأصول من غير مشاكل file://) ---------- */
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".css": "text/css; charset=utf-8", ".webp": "image/webp",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon"
};
function startServer() {
  const server = createServer((req, res) => {
    const url = decodeURIComponent((req.url || "/").split("?")[0]);
    const file = url === "/tools/card-maker.html" ? MAKER
      : url.startsWith("/__photo/") ? url.slice("/__photo/".length)
      : join(root, url);
    if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end("404"); return; }
    res.writeHead(200, { "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  return new Promise(done => server.listen(0, "127.0.0.1", () => done(server)));
}
const photoUrl = file => file.startsWith(root)
  ? "/" + file.slice(root.length + 1).split(/[\\/]/).join("/")
  : "/__photo/" + encodeURIComponent(file);

/* ---------- Chrome مخفي + CDP ---------- */
function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
    process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe")
  ].filter(Boolean);
  return candidates.find(candidate => { try { return existsSync(candidate); } catch (error) { return false; } }) || null;
}
const sleep = ms => new Promise(done => setTimeout(done, ms));

async function openBrowser(url) {
  const chrome = findChrome();
  if (!chrome) throw new Error("مش لاقي Chrome. حدد المسار بـ CHROME_PATH.");
  const profile = mkdtempSync(join(tmpdir(), "gg-rebuild-"));
  const flags = ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run",
    "--no-default-browser-check", "--disable-gpu", "--disable-dev-shm-usage", "--hide-scrollbars", "--mute-audio",
    "--disable-extensions", "--window-size=700,900", url];
  if (process.platform === "linux") flags.unshift("--no-sandbox");
  const child = spawn(chrome, flags, { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr += chunk.toString(); });
  const portFile = join(profile, "DevToolsActivePort");
  let port = null;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (existsSync(portFile)) { port = readFileSync(portFile, "utf8").split("\n")[0].trim(); if (port) break; }
    if (child.exitCode !== null) throw new Error(`Chrome قفل بدري: ${stderr.slice(-400)}`);
    await sleep(100);
  }
  if (!port) throw new Error(`Chrome مفتحش منفذ التصحيح: ${stderr.slice(-400)}`);
  let page = null;
  for (let attempt = 0; attempt < 100 && !page; attempt++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    page = list.find(target => target.type === "page" && target.webSocketDebuggerUrl);
    if (!page) await sleep(100);
  }
  if (!page) throw new Error("مفيش صفحة في Chrome.");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.addEventListener("open", done); socket.addEventListener("error", fail); });
  let counter = 0;
  const pending = new Map();
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id);
      pending.delete(message.id);
      message.error ? fail(new Error(message.error.message)) : done(message.result);
    }
  });
  const send = (method, params = {}) => new Promise((done, fail) => {
    const id = ++counter;
    pending.set(id, { done, fail });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send("Runtime.enable");
  for (let attempt = 0; attempt < 200; attempt++) {
    const probe = await send("Runtime.evaluate", { expression: "typeof window.GG_CARD_RENDER === 'function'", returnByValue: true });
    if (probe.result && probe.result.value === true) break;
    await sleep(100);
  }
  const close = async () => {
    try { socket.close(); } catch (error) { /* خلاص */ }
    try { child.kill("SIGKILL"); } catch (error) { /* خلاص */ }
    await sleep(150);
    try { rmSync(profile, { recursive: true, force: true }); } catch (error) { /* خلاص */ }
  };
  return { send, close };
}

/* ---------- فحص الناتج ---------- */
function webpSize(buffer) {
  if (buffer.length < 30 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WEBP") return null;
  const kind = buffer.toString("ascii", 12, 16);
  if (kind === "VP8X") return { w: 1 + buffer.readUIntLE(24, 3), h: 1 + buffer.readUIntLE(27, 3) };
  if (kind === "VP8L") { const bits = buffer.readUInt32LE(21); return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }; }
  if (kind === "VP8 ") return { w: buffer.readUInt16LE(26) & 0x3fff, h: buffer.readUInt16LE(28) & 0x3fff };
  return null;
}
const sha = buffer => createHash("sha1").update(buffer).digest("hex");

/* ---------- التشغيل ---------- */
async function main() {
  if (MAKER_BAD) {
    throw new Error(`مسار الكارت ميكر اللي اتحدد مش موجود: ${MAKER_BAD}. مفيش أي حاجة اتلمست.`);
  }
  if (!MAKER) {
    throw new Error("مش لاقي card-maker.html. الكارت ميكر مش في الريبو العام — حدد مساره بـ GG_CARD_MAKER=/path/card-maker.html أو --maker /path/card-maker.html. مفيش أي حاجة اتلمست.");
  }
  const players = readPlayers();
  const specs = readJson(SPECS_FILE, {});
  const store = readJson(FINGERPRINTS_FILE, { version: 1, cards: {} });
  if (!store.cards) store.cards = {};

  /* --seed: أول مرة — بنفتكر إن الكروت الحالية مطابقة للداتا الحالية */
  if (SEED) {
    let seeded = 0;
    for (const player of players) {
      const key = cardKey(player);
      if (!key) continue;
      store.cards[key] = { n: player.n, fp: fingerprint(player, frameFor(player, specs[key])) };
      seeded++;
    }
    if (!DRY) writeFileSync(FINGERPRINTS_FILE, JSON.stringify(store, null, 2) + "\n");
    console.log(`تم بصم ${seeded} كارت في ${basename(FINGERPRINTS_FILE)} (${DRY ? "معاينة" : "اتكتب"})`);
    return;
  }

  /* كشف اللي اتغير */
  const jobs = [], untouched = [], skipped = [], orphans = [];
  const seen = new Set();
  for (const player of players) {
    const key = cardKey(player);
    if (!key) { skipped.push({ n: player.n, why: "مفيش art في الداتا" }); continue; }
    seen.add(key);
    const frame = frameFor(player, specs[key]);
    const fp = fingerprint(player, frame);
    const record = store.cards[key];
    const file = cardPath(player);
    const missing = !existsSync(file);
    const changed = FORCE || !record || record.fp !== fp;
    const wanted = CHECK ? String(player.n || "").toLowerCase().includes(CHECK) || key.toLowerCase().includes(CHECK)
      : ONLY ? String(player.n || "").toLowerCase().includes(ONLY) || key.toLowerCase().includes(ONLY) : true;
    if (!wanted) { untouched.push(player); continue; }
    if (CHECK) { const photo = photoFor(player, specs[key]); if (!photo) { skipped.push({ n: player.n, key, why: "مفيش صورة اللاعب للمقارنة" }); continue; } jobs.push({ player, key, frame, fp, photo, check: true, reason: "مقارنة" }); continue; }
    if (!changed && !missing) { untouched.push(player); continue; }
    const photo = photoFor(player, specs[key]);
    if (!photo) {
      skipped.push({ n: player.n, key, why: missing ? "مفيش ملف كارت وأصلًا مفيش صورة اللاعب" : "الكارت قديم ومحتاج صورة اللاعب (assets/player-photos)" });
      continue;
    }
    jobs.push({ player, key, frame, fp, photo, reason: missing ? "ملف الكارت مش موجود" : "البيانات اتغيرت" });
  }
  for (const key of Object.keys(store.cards)) if (!seen.has(key)) orphans.push(key);

  const report = { checked: players.length, rebuilt: [], untouched: untouched.length, skipped, orphans, dryRun: DRY };
  if (!jobs.length) {
    printReport(report);
    return;
  }

  const server = await startServer();
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser = null;
  try {
    browser = await openBrowser(`${origin}/tools/card-maker.html`);
    for (const job of jobs) {
      const player = job.player;
      const spec = {
        name: player.n, ovr: player.r, role: player.role, alt: player.alt || [], rarity: player.rarity,
        nat: player.nat, club: player.club, league: player.league, stats: player.stats,
        textColor: player.statColor || (specs[job.key] && specs[job.key].textColor) || null,
        photo: photoUrl(job.photo), zoom: job.frame.zoom, photoX: job.frame.photoX, photoY: job.frame.photoY
      };
      const result = await browser.send("Runtime.evaluate", {
        expression: `window.GG_CARD_RENDER(${JSON.stringify(spec)})`, awaitPromise: true, returnByValue: true
      });
      if (result.exceptionDetails) {
        const text = (result.exceptionDetails.exception && result.exceptionDetails.exception.description) || result.exceptionDetails.text;
        throw new Error(`فشل رسم كارت ${player.n}: ${text}`);
      }
      const dataUrl = result.result && result.result.value;
      if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/webp")) throw new Error(`مفيش webp رجع لكارت ${player.n}`);
      const buffer = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
      const size = webpSize(buffer);
      if (!size || size.w !== CARD_W || size.h !== CARD_H) {
        throw new Error(`كارت ${player.n} مقاسه غلط: ${size ? `${size.w}×${size.h}` : "مش webp صالح"}`);
      }
      const target = cardPath(player);
      if (job.check) {
        const outDir = join(tmpdir(), "gg-render-check");
        mkdirSync(outDir, { recursive: true });
        const outFile = join(outDir, `${job.key}.webp`);
        writeFileSync(outFile, buffer);
        const current = existsSync(target) ? readFileSync(target) : null;
        report.rebuilt.push({
          n: player.n, key: job.key, reason: job.check ? "مقارنة" : job.reason,
          bytes: buffer.length, hash: sha(buffer), currentHash: current ? sha(current) : null,
          identical: current ? sha(current) === sha(buffer) : false, written: outFile
        });
        continue;
      }
      if (DRY) {
        report.rebuilt.push({ n: player.n, key: job.key, reason: job.reason, bytes: buffer.length, hash: sha(buffer), dryRun: true });
        continue;
      }
      mkdirSync(dirname(target), { recursive: true });
      const temporary = `${target}.tmp-${process.pid}`;
      writeFileSync(temporary, buffer);
      renameSync(temporary, target);
      store.cards[job.key] = { n: player.n, fp: job.fp };
      report.rebuilt.push({ n: player.n, key: job.key, reason: job.reason, bytes: buffer.length, hash: sha(buffer), file: player.art });
    }
  } finally {
    if (browser) await browser.close();
    server.close();
  }

  if (!DRY && !CHECK && report.rebuilt.length) {
    writeFileSync(FINGERPRINTS_FILE, JSON.stringify(store, null, 2) + "\n");
  }

  /* build-manifest بعد أي كتابة فعلية */
  if (!DRY && !CHECK && report.rebuilt.length && !has("no-manifest")) {
    const run = spawnSync(process.execPath, [join(root, "tools/build-manifest.mjs")], { cwd: root, encoding: "utf8" });
    report.manifest = { ok: run.status === 0, output: `${run.stdout || ""}${run.stderr || ""}`.trim() };
  }
  printReport(report);
}

function printReport(report) {
  if (JSON_OUT) { console.log(JSON.stringify(report, null, 2)); return; }
  const lines = [];
  if (CHECK) {
    lines.push(`مقارنة رسم: ${report.rebuilt.length} كارت`);
    for (const item of report.rebuilt) {
      lines.push(`  ${item.n}: ${item.identical ? "مطابق تمامًا (نفس الـhash)" : "مش مطابق للـhash"}`);
      lines.push(`    الجديد ${item.hash} (${(item.bytes / 1024).toFixed(0)} KB) · الموجود ${item.currentHash || "مفيش"}`);
      if (item.written) lines.push(`    الصورة: ${item.written}`);
    }
    return console.log(lines.join("\n"));
  }
  lines.push(`الكارت ميكر: ${MAKER}`);
  lines.push(`اتفحص: ${report.checked} لاعب`);
  if (report.dryRun) lines.push("وضع المعاينة — مفيش أي ملف اتكتب");
  lines.push(report.rebuilt.length ? `اتولدوا: ${report.rebuilt.length}` : "اتولدوا: 0 — مفيش حاجة اتغيرت");
  for (const item of report.rebuilt) {
    lines.push(`  + ${item.n} — ${item.reason}${item.dryRun ? " (معاينة)" : ` · ${(item.bytes / 1024).toFixed(0)} KB`}`);
  }
  lines.push(`زي ما هم: ${report.untouched}`);
  if (report.skipped.length) {
    lines.push(`اتخطوا: ${report.skipped.length} (كارتهم ما اتلمسش)`);
    for (const item of report.skipped) lines.push(`  ! ${item.n} — ${item.why}`);
  }
  if (report.orphans.length) lines.push(`بصمات لكروت مش موجودة في الداتا (سيبتها زي ما هي): ${report.orphans.join(", ")}`);
  if (report.manifest) lines.push(report.manifest.ok ? "build-manifest: تمام" : `build-manifest فشل:\n${report.manifest.output}`);
  console.log(lines.join("\n"));
}

main().catch(error => { console.error(`✗ ${error.message}`); process.exit(1); });
