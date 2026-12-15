#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs, stripVTControlCharacters } from "node:util";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const { values } = parseArgs({ options: { "pr-body": { type: "string" } } });
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const headSha = git("rev-parse", "HEAD");
const receipt = `.agents/gates/${headSha}.json`;
const exitCodes = {};

function checkCheckout() {
  if (
    git("rev-parse", "HEAD") !== headSha ||
    git("status", "--porcelain", "-uall")
  ) {
    throw new Error(
      "Gate requires the same clean, committed checkout throughout.",
    );
  }
}

function run(id, command, args) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  process.stdout.write(result.stdout ?? "");
  if (result.error) throw result.error;
  exitCodes[id] = result.status;
  if (result.status !== 0)
    throw new Error(`${id} failed (${result.signal ?? result.status})`);
  return stripVTControlCharacters(result.stdout);
}

function npm(script) {
  return process.platform === "win32"
    ? run(script, "cmd.exe", ["/d", "/c", "npm.cmd", "run", script])
    : run(script, "npm", ["run", script]);
}

function count(output, pattern) {
  const value = Number(output.match(pattern)?.[1]);
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error(`Missing result for ${pattern}`);
  return value;
}

function main() {
  // A failed rerun must never leave an earlier success available to the merger.
  rmSync(receipt, { force: true });
  checkCheckout();
  git("fetch", "--quiet", "origin", "main");
  const baseSha = git("rev-parse", "refs/remotes/origin/main");
  // gate-receipt accepts the tested head as mergeSha for fast-forward merges.
  if (git("merge-base", baseSha, headSha) !== baseSha) {
    throw new Error(
      "Integrate origin/main into the PR branch before gating it.",
    );
  }

  const verification = npm("verify");
  const motion = npm("test:motion");
  const args = ["scripts/test-staleness.mjs", "--base", baseSha];
  if (values["pr-body"]) args.push("--pr-body", values["pr-body"]);
  const staleness = run("staleness", process.execPath, args);
  const nodePass = /^# pass (\d+)/m;
  const verify = {
    draftEdits: count(
      verification,
      /Draft verification passed for (\d+) edits/,
    ),
    components: count(verification, /^\s*Tests\s+(\d+) passed/m),
    sites: count(verification, nodePass),
    motion: count(motion, nodePass),
    testFilesScanned: count(staleness, /clean \((\d+) test files scanned/),
  };
  checkCheckout();
  if (git("rev-parse", "refs/remotes/origin/main") !== baseSha) {
    throw new Error("origin/main moved during verification. Re-run the gate.");
  }
  const result = {
    headSha,
    baseSha,
    mergeSha: headSha,
    baseRef: "main",
    createdAt: new Date().toISOString(),
    tests: {
      passed: verify.components + verify.sites + verify.motion,
      failed: 0,
    },
    verify,
    exitCodes,
  };
  mkdirSync(".agents/gates", { recursive: true });
  const temporary = `${receipt}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(result, null, 2) + "\n");
  renameSync(temporary, receipt);
  console.log(`Gate passed. Wrote ${receipt}`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
