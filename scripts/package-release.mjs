import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { sha256 } from "../src/hash.js";
import { tarMetadata } from "./tar-metadata.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseDirectory = path.join(root, "release");
const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error("npm_execpath is unavailable; run this as `npm run package`.");
}

await mkdir(releaseDirectory, { recursive: true });
const expectedName = `${packageJson.name}-${packageJson.version}.tgz`;
await unlink(path.join(releaseDirectory, expectedName)).catch((error) => {
  if (error.code !== "ENOENT") {
    throw error;
  }
});

const packed = spawnSync(
  process.execPath,
  [npmCli, "pack", "--json", "--pack-destination", releaseDirectory],
  {
    cwd: root,
    encoding: "utf8",
    env: {
      ...process.env,
      npm_config_cache: path.join(root, ".npm-cache")
    }
  }
);
if (packed.status !== 0) {
  throw new Error(`npm pack failed:\n${packed.stderr || packed.stdout}`);
}
const result = JSON.parse(packed.stdout)[0];
if (result.filename !== expectedName) {
  throw new Error(`Unexpected package filename: ${result.filename}`);
}
const archivePath = path.join(releaseDirectory, result.filename);
const archive = await readFile(archivePath);
const metadata = tarMetadata(archive);
const required = [
  "package/bin/hass-refactor.js",
  "package/src/index.js",
  "package/examples/renames.json",
  "package/README.md",
  "package/LICENSE"
];
const archivedPaths = new Set(metadata.map((entry) => entry.path));
for (const requiredPath of required) {
  if (!archivedPaths.has(requiredPath)) {
    throw new Error(`Release package is missing ${requiredPath}.`);
  }
}

const manifest = {
  formatVersion: 1,
  package: packageJson.name,
  version: packageJson.version,
  node: packageJson.engines.node,
  file: result.filename,
  size: (await stat(archivePath)).size,
  sha256: sha256(archive),
  entries: metadata.length,
  normalizedMtimes: [...new Set(metadata.map((entry) => entry.mtime))].sort()
};
await writeFile(
  path.join(releaseDirectory, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`
);
await writeFile(
  path.join(releaseDirectory, "checksums.txt"),
  `${manifest.sha256}  ${manifest.file}\n`
);
process.stdout.write(
  `Packaged ${manifest.file} (${manifest.size} bytes, ${manifest.entries} tar entries, SHA-256 ${manifest.sha256}).\n`
);
