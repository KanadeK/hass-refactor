import path from "node:path";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { projectFiles } from "./project-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = await projectFiles(root);
const failures = [];
const textExtensions = new Set([
  ".js",
  ".mjs",
  ".json",
  ".md",
  ".yaml",
  ".yml",
  ".html",
  ".svg",
  ".txt",
  ".cff"
]);

for (const filePath of files) {
  const relative = path.relative(root, filePath).split(path.sep).join("/");
  const extension = path.extname(filePath).toLowerCase();
  const isStorageJson = relative.startsWith("examples/") && relative.includes("/.storage/");
  if (extension === ".json" || isStorageJson) {
    try {
      JSON.parse(await readFile(filePath, "utf8"));
    } catch (error) {
      failures.push(`${relative}: invalid JSON (${error.message})`);
    }
  }
  if (extension === ".js" || extension === ".mjs") {
    const checked = spawnSync(process.execPath, ["--check", filePath], {
      encoding: "utf8"
    });
    if (checked.status !== 0) {
      failures.push(`${relative}: ${checked.stderr.trim()}`);
    }
  }
  if (textExtensions.has(extension) || isStorageJson || !extension) {
    const text = await readFile(filePath, "utf8");
    if (text.length > 0 && !text.endsWith("\n")) {
      failures.push(`${relative}: missing final newline`);
    }
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/[ \t]+$/.test(line)) {
        failures.push(`${relative}:${index + 1}: trailing whitespace`);
      }
    });
  }
}

const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
if (packageJson.version !== lock.version) {
  failures.push("package.json and package-lock.json versions differ");
}
if (packageJson.dependencies || packageJson.devDependencies) {
  failures.push("v0.1.0 must remain zero-dependency");
}

if (failures.length > 0) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Lint passed for ${files.length} project files.\n`);
}
