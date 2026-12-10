/* ================= THUMBNAILS · tools/build-thumbs.mjs =================
   يولّد مصغّرات 200px WebP لكروت اللاعبين في assets/custom-cards/thumbs/
   ويكتب assets/thumbs-manifest.json اللي اللعبة بتقراه عشان تستخدم المصغرة في السوق
   وترجع للأصل لو المصغرة ناقصة.

   التشغيل:  node tools/build-thumbs.mjs
   idempotent: بيتخطى أي مصغرة موجودة وأحدث من الصورة الأصلية.
   بيتشغل تلقائيًا في .github/workflows/build-manifest.yml قبل build-manifest.mjs. */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'assets/custom-cards');
const OUT_DIR = path.join(SRC_DIR, 'thumbs');
const MANIFEST = path.join(ROOT, 'assets/thumbs-manifest.json');
const WIDTH = 200;
const QUALITY = 82;
const CONCURRENCY = 16;

function ffmpegAvailable() {
  return new Promise(resolve => {
    execFile('ffmpeg', ['-version'], error => resolve(!error));
  });
}

function convert(src, dest) {
  return new Promise(resolve => {
    execFile('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-vf', `scale=${WIDTH}:-1:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(QUALITY), '-compression_level', '6', dest], error => resolve(!error));
  });
}

async function main() {
  if (!(await ffmpegAvailable())) {
    console.error('build-thumbs: ffmpeg مش موجود — المصغرات مش هتتولّد.');
    process.exit(1);
  }
  if (!fs.existsSync(SRC_DIR)) {
    console.error('build-thumbs: مفيش مجلد assets/custom-cards');
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sources = fs.readdirSync(SRC_DIR).filter(name => /\.webp$/i.test(name));
  const manifest = {};
  const todo = [];
  let skipped = 0;
  for (const name of sources) {
    const rel = `assets/custom-cards/${name}`;
    const thumbRel = `assets/custom-cards/thumbs/${name}`;
    const src = path.join(SRC_DIR, name);
    const dest = path.join(OUT_DIR, name);
    const srcStat = fs.statSync(src);
    if (fs.existsSync(dest)) {
      const destStat = fs.statSync(dest);
      if (destStat.mtimeMs >= srcStat.mtimeMs && destStat.size > 0) {
        manifest[rel] = thumbRel;
        skipped++;
        continue;
      }
    }
    todo.push({ src, dest, rel, thumbRel });
  }
  let done = 0, failed = 0;
  const queue = todo.slice();
  const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length || 1) }, async () => {
    while (queue.length) {
      const job = queue.shift();
      const ok = await convert(job.src, job.dest);
      if (ok && fs.existsSync(job.dest) && fs.statSync(job.dest).size > 0) {
        manifest[job.rel] = job.thumbRel;
        done++;
      } else {
        failed++;
        console.warn('build-thumbs: فشلت', job.rel);
      }
    }
  });
  await Promise.all(workers);
  /* أي مصغرة لصورة اتشالت من الأصل تتشال */
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (!/\.webp$/i.test(name)) continue;
    if (!sources.includes(name)) fs.rmSync(path.join(OUT_DIR, name), { force: true });
  }
  const ordered = {};
  Object.keys(manifest).sort().forEach(key => { ordered[key] = manifest[key]; });
  fs.writeFileSync(MANIFEST, JSON.stringify({ count: Object.keys(ordered).length, width: WIDTH, quality: QUALITY, files: ordered }, null, 0));
  console.log(`build-thumbs: ${done} جديد · ${skipped} موجود · ${failed} فشل · الإجمالي ${Object.keys(ordered).length}`);
}

main();
