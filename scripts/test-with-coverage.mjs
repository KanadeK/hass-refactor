import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const minimums = {
  lines: 90,
  branches: 80,
  functions: 85
};
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const testFiles = readdirSync(path.join(root, "test"))
  .filter((name) => name.endsWith(".test.js"))
  .sort()
  .map((name) => path.join(root, "test", name));
const result = spawnSync(
  process.execPath,
  ["--test", "--experimental-test-coverage", ...testFiles],
  {
    cwd: root,
    encoding: "utf8",
    env: process.env
  }
);

process.stdout.write(result.stdout);
process.stderr.write(result.stderr);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

const summary = result.stdout.match(
  /all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|/
);

if (!summary) {
  process.stderr.write("Could not read the Node test coverage summary.\n");
  process.exit(1);
}

const actual = {
  lines: Number(summary[1]),
  branches: Number(summary[2]),
  functions: Number(summary[3])
};
const failures = Object.entries(minimums)
  .filter(([metric, minimum]) => actual[metric] < minimum)
  .map(
    ([metric, minimum]) =>
      `${metric}: ${actual[metric].toFixed(2)}% (minimum ${minimum.toFixed(2)}%)`
  );

if (failures.length > 0) {
  process.stderr.write(`Coverage threshold failed:\n- ${failures.join("\n- ")}\n`);
  process.exit(1);
}

process.stdout.write(
  `Coverage thresholds passed: lines ${actual.lines.toFixed(2)}%, ` +
    `branches ${actual.branches.toFixed(2)}%, ` +
    `functions ${actual.functions.toFixed(2)}%.\n`
);
