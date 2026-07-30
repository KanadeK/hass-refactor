import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { sha256 } from "../src/hash.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const steps = [
  ["lint", ["scripts/lint.mjs"]],
  [
    "tests",
    [
      "--test",
      "--experimental-test-coverage",
      "--test-coverage-include=src/**/*.js",
      "--test-coverage-exclude=src/cli.js",
      "--test-coverage-lines=90",
      "--test-coverage-functions=85",
      "--test-coverage-branches=80"
    ]
  ],
  ["demo", ["scripts/verify-demo.mjs"]],
  ["security", ["scripts/security-scan.mjs"]],
  ["package-determinism", ["scripts/determinism-check.mjs"]],
  ["package", ["scripts/package-release.mjs"]]
];
const completed = [];

for (const [name, arguments_] of steps) {
  process.stdout.write(`\n[release-check] ${name}\n`);
  const result = spawnSync(process.execPath, arguments_, {
    cwd: root,
    encoding: "utf8",
    env: process.env
  });
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  completed.push(name);
}

const releaseDirectory = path.join(root, "release");
const manifest = JSON.parse(
  await readFile(path.join(releaseDirectory, "manifest.json"), "utf8")
);
const gate = {
  formatVersion: 1,
  generatedAt: new Date().toISOString(),
  status: "passed",
  package: packageJson.name,
  version: packageJson.version,
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  steps: completed,
  artifact: {
    file: manifest.file,
    size: manifest.size,
    sha256: manifest.sha256
  }
};
const gatePath = path.join(releaseDirectory, "release-gate.json");
await writeFile(gatePath, `${JSON.stringify(gate, null, 2)}\n`);
const manifestBuffer = await readFile(path.join(releaseDirectory, "manifest.json"));
const gateBuffer = await readFile(gatePath);
await writeFile(
  path.join(releaseDirectory, "checksums.txt"),
  [
    `${manifest.sha256}  ${manifest.file}`,
    `${sha256(manifestBuffer)}  manifest.json`,
    `${sha256(gateBuffer)}  release-gate.json`,
    ""
  ].join("\n")
);
process.stdout.write(
  `\nRelease gate passed for ${packageJson.name} v${packageJson.version}.\n`
);
