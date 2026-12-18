const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "../../../..");
// The game page moved out of index.html (the marketing site lives there now).
// Read the page that actually carries the game script manifest, and keep
// index.html as the fallback for older layouts.
const pageName = fs.existsSync(path.join(root, "game.html")) ? "game.html" : "index.html";
const html = fs.readFileSync(path.join(root, pageName), "utf8");

function loadOrder() {
  // Anchor on the loader call, then walk back to the "[" that opens the array.
  // The old start anchor ("var V = Math.floor") broke whenever index.html's
  // cache-busting line changed, which made this test fail while the game was fine.
  const end = html.indexOf('].forEach(function (f)');
  assert.notEqual(end, -1, `${pageName} script manifest end must exist`);
  const start = html.lastIndexOf("[", end);
  assert.notEqual(start, -1, `${pageName} script manifest start must exist`);
  assert.ok(start < end, `${pageName} script manifest start must come before its end`);
  const manifest = html.slice(start, end);
  assert.ok(!manifest.includes("]"), `${pageName} script manifest start must be the array opener`);
  return [...manifest.matchAll(/"((?:js|data|packs)\/[^"]+\.js)"/g)].map(match => match[1]);
}

test("game page local script manifest points to existing files in load order", () => {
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

test("every local script in the game page manifest parses without a JavaScript syntax error", () => {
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
