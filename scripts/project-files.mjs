import path from "node:path";
import { readdir } from "node:fs/promises";

const SKIP = new Set([
  ".git",
  ".hass-refactor",
  ".npm-cache",
  ".tmp",
  "coverage",
  "node_modules",
  "release"
]);

export async function projectFiles(root) {
  const files = [];

  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (entry.isDirectory() && SKIP.has(entry.name)) {
        continue;
      }
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(filePath);
      } else if (entry.isFile()) {
        files.push(filePath);
      }
    }
  }

  await visit(root);
  return files;
}
