// F-006 never-again check: the service worker version moves whenever a
// precached file changes. Otherwise every installed copy keeps serving the
// old bytes. Usage: node test/sw-version-moves.mjs <base-commit-or-ref>
// Compares <base>...HEAD. With no usable base (first push, force-push) it
// says so and passes, like GUL's check.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const base = process.argv[2] || "";
const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
function ok(msg) { console.log("PASS: " + msg); process.exit(0); }
if (!base || /^0+$/.test(base)) ok("no earlier commit to compare against");
try { git("cat-file", "-e", base + "^{commit}"); } catch { ok("base " + base + " is not available here"); }

const versionOf = (src) => {
  const m = src.match(/const VERSION = 'v(\d+)'/);
  if (!m) throw new Error("public/sw.js has no const VERSION = 'vN'");
  return Number(m[1]);
};
const shellOf = (src) => {
  const block = src.slice(src.indexOf("const SHELL = ["), src.indexOf("];", src.indexOf("const SHELL = [")));
  return [...block.matchAll(/'\.\/([^']*)'/g)].map((m) => "public/" + (m[1] || "index.html"));
};

const now = readFileSync("public/sw.js", "utf8");
const shell = new Set(shellOf(now));
let changedRaw;
try { changedRaw = git("diff", "--name-only", base + "...HEAD"); }
catch { ok("no shared history with " + base + " (orphan or unrelated history)"); }
const changed = changedRaw.split("\n").filter(Boolean);
const hits = changed.filter((f) => shell.has(f));
if (!hits.length) ok("no precached file changed (" + changed.length + " files changed)");

let old;
try { old = versionOf(git("show", base + ":public/sw.js")); } catch { ok("sw.js did not exist at base"); }
const next = versionOf(now);
console.log("precached files changed:\n  " + hits.join("\n  "));
console.log("VERSION: v" + old + " -> v" + next);
if (next <= old) {
  console.error("::error file=public/sw.js::still v" + next + " - bump VERSION, or every installed copy keeps serving the old bytes (F-006)");
  process.exit(1);
}
ok("VERSION moved with the shell");
