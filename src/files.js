import path from "node:path";
import { readdir, stat } from "node:fs/promises";
import { toPosix } from "./paths.js";

const SKIPPED_DIRECTORIES = new Set([
  ".git",
  ".hass-refactor",
  ".venv",
  "__pycache__",
  "node_modules"
]);

export const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

export async function walkFiles(root, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const files = [];
  const issues = [];

  async function visit(absoluteDirectory, relativeDirectory) {
    const entries = await readdir(absoluteDirectory, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));

    for (const entry of entries) {
      const relativePath = relativeDirectory
        ? path.join(relativeDirectory, entry.name)
        : entry.name;
      const absolutePath = path.join(absoluteDirectory, entry.name);
      const portablePath = toPosix(relativePath);

      if (entry.isSymbolicLink()) {
        issues.push({
          severity: "warning",
          code: "symlink-skipped",
          path: portablePath,
          message: "Symbolic links are not followed or copied."
        });
        continue;
      }
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name)) {
          await visit(absolutePath, relativePath);
        }
        continue;
      }
      if (!entry.isFile()) {
        issues.push({
          severity: "warning",
          code: "special-file-skipped",
          path: portablePath,
          message: "Only regular files are inspected."
        });
        continue;
      }

      const metadata = await stat(absolutePath);
      if (metadata.size > maxBytes) {
        issues.push({
          severity: "warning",
          code: "large-file-skipped",
          path: portablePath,
          message: `File is ${metadata.size} bytes; limit is ${maxBytes} bytes.`
        });
        continue;
      }
      files.push({
        absolutePath,
        relativePath: portablePath,
        size: metadata.size,
        mode: metadata.mode
      });
    }
  }

  await visit(path.resolve(root), "");
  return { files, issues };
}

export function isProbablyBinary(buffer) {
  const length = Math.min(buffer.length, 8192);
  for (let index = 0; index < length; index += 1) {
    if (buffer[index] === 0) {
      return true;
    }
  }
  return false;
}

export function isIgnoredDirectoryName(name) {
  return SKIPPED_DIRECTORIES.has(name);
}
