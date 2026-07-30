import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";

const tag = process.argv[2];
if (!tag) {
  throw new Error("Usage: node scripts/verify-tag.mjs vX.Y.Z");
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const expected = `v${packageJson.version}`;
if (tag !== expected) {
  throw new Error(`Tag ${tag} does not match package version ${expected}.`);
}
process.stdout.write(`Tag ${tag} matches package version.\n`);
