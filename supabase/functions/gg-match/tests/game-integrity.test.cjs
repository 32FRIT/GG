const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../../../..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

function loadOrder() {
  const start = html.indexOf('var V = Math.floor');
  const end = html.indexOf('].forEach(function (f)', start);
  assert.notEqual(start, -1, "index.html script manifest start must exist");
  assert.notEqual(end, -1, "index.html script manifest end must exist");
  const manifest = html.slice(start, end);
  return [...manifest.matchAll(/"((?:js|data|packs)\/[^"]+\.js)"/g)].map(match => match[1]);
}

test("index.html local script manifest points to existing files in load order", () => {
  const scripts = loadOrder();
  assert.ok(scripts.length >= 40, `expected full game script manifest, found ${scripts.length}`);
  assert.equal(new Set(scripts).size, scripts.length, "script manifest must not load a file twice");
  for (const script of scripts) {
    assert.ok(fs.existsSync(path.join(root, script)), `missing local script: ${script}`);
  }
  assert.ok(scripts.indexOf("js/06c-engines.js") < scripts.indexOf("js/06b-coach.js"),
    "shared match engine must load before coach mode");
  assert.ok(scripts.indexOf("js/07d-division-server.js") > scripts.indexOf("js/06b-coach.js"),
    "division adapter must load after coach mode");
});

test("every local script in the index manifest parses without a JavaScript syntax error", () => {
  const scripts = loadOrder();
  const failures = [];
  for (const script of scripts) {
    const checked = spawnSync(process.execPath, ["--check", path.join(root, script)], { encoding: "utf8" });
    if (checked.status !== 0) {
      failures.push({
        script,
        status: checked.status,
        output: (checked.stderr || checked.stdout || "node --check failed").trim()
      });
    }
  }
  assert.deepEqual(failures, [], failures.map(item => `${item.script}: ${item.output}`).join("\n"));
});

test("card reveal duration follows rarity and keeps animation/audio on the same scaled timeline", () => {
  const reveal = fs.readFileSync(path.join(root, "js/05d-card-reveal.js"), "utf8");
  assert.match(reveal, /GGR_DURATION_HIGH_MS\s*=\s*20000/);
  assert.match(reveal, /GGR_DURATION_BASE_MS\s*=\s*15000/);
  assert.match(reveal, /tier === "special" \|\| tier === "legendary" \|\| tier === "icon"/);
  assert.match(reveal, /const playbackScale = durationMs \/ GGR_CLOSE_MS/);
  assert.match(reveal, /animation\.playbackRate = rate/);
  assert.match(reveal, /scale: playbackScale/);
  assert.match(reveal, /setTimeout\(finish, durationMs\)/);
});
