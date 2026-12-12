#!/usr/bin/env node
// Stop hook for the nonstop-run skill.
// Blocks the agent from ending its turn while .nonstop/STATE.md says "STATUS: RUNNING".
// Allows stopping when: no state file, status is DONE/BLOCKED, or the agent is spinning
// (several blocks in a row with no change to STATE.md).

import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const MAX_STALE_BLOCKS = 5; // consecutive blocks without STATE.md changing

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

let input = {};
try {
  input = JSON.parse(readStdin() || "{}");
} catch {
  process.exit(0);
}

const cwd = input.cwd || process.cwd();
const stateFile = join(cwd, ".nonstop", "STATE.md");
if (!existsSync(stateFile)) process.exit(0);

const text = readFileSync(stateFile, "utf8");
const match = text.match(/^STATUS:\s*([A-Z]+)/m);
const status = match ? match[1] : "RUNNING";
if (status !== "RUNNING") process.exit(0);

// Spin guard: allow stop if STATE.md has not changed across several blocks.
const guardFile = join(cwd, ".nonstop", "guard.json");
const mtime = statSync(stateFile).mtimeMs;
let guard = { mtime: 0, stale: 0 };
try {
  guard = JSON.parse(readFileSync(guardFile, "utf8"));
} catch {
  // first run
}
guard = guard.mtime === mtime ? { mtime, stale: guard.stale + 1 } : { mtime, stale: 0 };
try {
  mkdirSync(join(cwd, ".nonstop"), { recursive: true });
  writeFileSync(guardFile, JSON.stringify(guard));
} catch {
  // ignore write failures
}
if (guard.stale >= MAX_STALE_BLOCKS) process.exit(0);

process.stdout.write(
  JSON.stringify({
    decision: "block",
    reason:
      "nonstop-run is active (STATUS: RUNNING in .nonstop/STATE.md). Do not stop. " +
      "Re-read STATE.md, continue with NEXT ACTION, and update STATE.md after each step. " +
      "Set STATUS to DONE only after every acceptance check passes, or BLOCKED if all remaining tasks are parked.",
  })
);
