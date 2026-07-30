import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { sha256, canonicalJson } from "../src/hash.js";
import { tarMetadata } from "./tar-metadata.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error(
    "npm_execpath is unavailable; run this as `npm run package:determinism`."
  );
}
const temporary = await mkdtemp(path.join(tmpdir(), "hass-refactor-pack-"));

async function pack(label) {
  const destination = path.join(temporary, label);
  await mkdir(destination);
  const result = spawnSync(
    process.execPath,
    [npmCli, "pack", "--json", "--pack-destination", destination],
    {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        npm_config_cache: path.join(temporary, "npm-cache")
      }
    }
  );
  if (result.status !== 0) {
    throw new Error(`npm pack ${label} failed:\n${result.stderr || result.stdout}`);
  }
  const fileName = JSON.parse(result.stdout)[0].filename;
  return readFile(path.join(destination, fileName));
}

const first = await pack("first");
await new Promise((resolve) => setTimeout(resolve, 1200));
const second = await pack("second");
assert.equal(sha256(first), sha256(second), "npm package bytes differ across runs");
assert.equal(
  canonicalJson(tarMetadata(first)),
  canonicalJson(tarMetadata(second)),
  "npm package tar metadata differs across runs"
);
const mtimes = [...new Set(tarMetadata(first).map((entry) => entry.mtime))];
process.stdout.write(
  `Deterministic package verified across separated runs: SHA-256 ${sha256(first)}, normalized mtimes ${mtimes.join(", ")}.\n`
);
