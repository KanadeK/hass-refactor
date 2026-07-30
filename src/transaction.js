import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  chmod,
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  stat,
  writeFile
} from "node:fs/promises";
import { assertSeparateRoots, isWithin } from "./paths.js";
import { sha256, sha256File } from "./hash.js";
import { scanDirectory } from "./scan.js";

function resolveInside(root, relativePath) {
  if (path.isAbsolute(relativePath)) {
    throw new Error(`Plan contains an absolute path: ${relativePath}`);
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, relativePath);
  if (resolved !== resolvedRoot && !isWithin(resolvedRoot, resolved)) {
    throw new Error(`Plan path escapes the target directory: ${relativePath}`);
  }
  return resolved;
}

async function ensureNewDirectory(target) {
  const existing = await stat(target).catch(() => null);
  if (existing) {
    throw new Error(`Target already exists; choose a new directory: ${target}`);
  }
  await mkdir(path.dirname(target), { recursive: true });
  await mkdir(target);
}

async function copyTree(source, target) {
  const skippedSymlinks = [];

  async function visit(sourceDirectory, targetDirectory, relativeDirectory) {
    const entries = await readdir(sourceDirectory, { withFileTypes: true });
    entries.sort((left, right) => left.name.localeCompare(right.name));
    for (const entry of entries) {
      if (entry.name === ".git" || entry.name === ".hass-refactor") {
        continue;
      }
      const sourcePath = path.join(sourceDirectory, entry.name);
      const targetPath = path.join(targetDirectory, entry.name);
      const relativePath = relativeDirectory
        ? path.join(relativeDirectory, entry.name)
        : entry.name;
      if (entry.isSymbolicLink()) {
        skippedSymlinks.push(relativePath.split(path.sep).join("/"));
      } else if (entry.isDirectory()) {
        await mkdir(targetPath);
        await visit(sourcePath, targetPath, relativePath);
      } else if (entry.isFile()) {
        await copyFile(sourcePath, targetPath);
      }
    }
  }

  await visit(source, target, "");
  return skippedSymlinks.sort();
}

async function atomicWrite(filePath, buffer, mode) {
  const temporaryPath = path.join(
    path.dirname(filePath),
    `.hass-refactor-tmp-${process.pid}-${randomUUID()}`
  );
  await writeFile(temporaryPath, buffer, { flag: "wx", mode });
  await rename(temporaryPath, filePath);
  if (typeof mode === "number") {
    await chmod(filePath, mode);
  }
}

function applyReplacements(text, replacements, relativePath) {
  let result = text;
  const descending = [...replacements].sort((left, right) => right.start - left.start);
  for (const replacement of descending) {
    const actual = result.slice(replacement.start, replacement.end);
    if (actual !== replacement.source) {
      throw new Error(
        `Planned span drifted in ${relativePath}:${replacement.line}:${replacement.column}; expected "${replacement.source}", found "${actual}".`
      );
    }
    result =
      result.slice(0, replacement.start) +
      replacement.target +
      result.slice(replacement.end);
  }
  return result;
}

async function validateSourceHashes(plan, sourceRoot) {
  const drift = [];
  for (const operation of plan.operations) {
    const filePath = resolveInside(sourceRoot, operation.path);
    const actual = await sha256File(filePath).catch(() => null);
    if (actual !== operation.beforeSha256) {
      drift.push({
        path: operation.path,
        expected: operation.beforeSha256,
        actual
      });
    }
  }
  if (drift.length > 0) {
    throw new Error(
      `Source drift detected in ${drift.map((item) => item.path).join(", ")}; create a fresh plan before applying.`
    );
  }
}

export async function applyPlan(plan, source, target) {
  if (plan.formatVersion !== 1) {
    throw new Error(`Unsupported plan format: ${plan.formatVersion}`);
  }
  if (plan.blockers.length > 0 || plan.status === "blocked") {
    throw new Error("Blocked plans cannot be applied.");
  }

  const sourceRoot = path.resolve(source);
  const targetRoot = path.resolve(target);
  assertSeparateRoots(sourceRoot, targetRoot);
  await validateSourceHashes(plan, sourceRoot);
  await ensureNewDirectory(targetRoot);
  const skippedSymlinks = await copyTree(sourceRoot, targetRoot);
  const metadataRoot = path.join(targetRoot, ".hass-refactor");
  const originalsRoot = path.join(metadataRoot, "originals");
  await mkdir(originalsRoot, { recursive: true });
  const changedFiles = [];

  for (const operation of plan.operations) {
    const targetPath = resolveInside(targetRoot, operation.path);
    const originalBuffer = await readFile(targetPath);
    const beforeHash = sha256(originalBuffer);
    if (beforeHash !== operation.beforeSha256) {
      throw new Error(`Copied file hash changed unexpectedly: ${operation.path}`);
    }

    const originalPath = resolveInside(originalsRoot, operation.path);
    await mkdir(path.dirname(originalPath), { recursive: true });
    await writeFile(originalPath, originalBuffer, { flag: "wx" });
    const transformed = applyReplacements(
      originalBuffer.toString("utf8"),
      operation.replacements,
      operation.path
    );
    const transformedBuffer = Buffer.from(transformed, "utf8");
    const metadata = await stat(targetPath);
    await atomicWrite(targetPath, transformedBuffer, metadata.mode);
    changedFiles.push({
      path: operation.path,
      beforeSha256: beforeHash,
      afterSha256: sha256(transformedBuffer),
      replacements: operation.replacements.length,
      originalPath: path.posix.join("originals", operation.path)
    });
  }

  const receipt = {
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    status: "applied",
    planDigest: plan.planDigest,
    sourceRoot,
    targetRoot,
    skippedSymlinks,
    manualReferences: plan.manualReferences.length,
    changedFiles
  };
  const receiptPath = path.join(metadataRoot, "receipt.json");
  await writeFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, {
    flag: "wx"
  });
  return { receipt, receiptPath };
}

export async function verifyApplied(plan, target) {
  const targetRoot = path.resolve(target);
  const receiptPath = path.join(targetRoot, ".hass-refactor", "receipt.json");
  const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
  const failures = [];

  if (receipt.planDigest !== plan.planDigest) {
    failures.push({
      code: "receipt-plan-mismatch",
      message: "Receipt does not belong to this plan."
    });
  }
  for (const changed of receipt.changedFiles) {
    const actual = await sha256File(resolveInside(targetRoot, changed.path)).catch(
      () => null
    );
    if (actual !== changed.afterSha256) {
      failures.push({
        code: "target-drift",
        path: changed.path,
        expected: changed.afterSha256,
        actual,
        message: "Target file differs from the applied receipt."
      });
    }
  }

  const scan = await scanDirectory(targetRoot);
  const remainingAutomatic = scan.occurrences.filter(
    (occurrence) =>
      occurrence.applyable && Object.hasOwn(plan.mapping, occurrence.entityId)
  );
  for (const occurrence of remainingAutomatic) {
    failures.push({
      code: "old-reference-remains",
      path: occurrence.path,
      line: occurrence.line,
      column: occurrence.column,
      message: `Applyable reference "${occurrence.entityId}" remains.`
    });
  }
  for (const issue of scan.issues.filter((item) => item.severity === "error")) {
    failures.push({
      code: issue.code,
      path: issue.path,
      message: issue.message
    });
  }

  const remainingManual = scan.occurrences.filter(
    (occurrence) =>
      !occurrence.applyable && Object.hasOwn(plan.mapping, occurrence.entityId)
  );
  return {
    formatVersion: 1,
    checkedAt: new Date().toISOString(),
    status:
      failures.length > 0
        ? "failed"
        : remainingManual.length > 0
          ? "passed-with-manual-review"
          : "passed",
    planDigest: plan.planDigest,
    targetRoot,
    checkedFiles: receipt.changedFiles.length,
    remainingManualReferences: remainingManual.map((occurrence) => ({
      entityId: occurrence.entityId,
      path: occurrence.path,
      line: occurrence.line,
      column: occurrence.column,
      context: occurrence.context
    })),
    failures
  };
}

export async function rollbackReceipt(receiptFile, target) {
  const targetRoot = path.resolve(target);
  const receiptPath = path.resolve(receiptFile);
  const receipt = JSON.parse(await readFile(receiptPath, "utf8"));
  if (receipt.status !== "applied") {
    throw new Error(`Receipt status is "${receipt.status}", not "applied".`);
  }

  const metadataRoot = path.dirname(receiptPath);
  const validated = [];
  for (const changed of receipt.changedFiles) {
    const targetPath = resolveInside(targetRoot, changed.path);
    const originalPath = resolveInside(metadataRoot, changed.originalPath);
    const currentHash = await sha256File(targetPath).catch(() => null);
    if (currentHash !== changed.afterSha256) {
      throw new Error(
        `Rollback refused because ${changed.path} changed after apply.`
      );
    }
    const originalBuffer = await readFile(originalPath);
    if (sha256(originalBuffer) !== changed.beforeSha256) {
      throw new Error(`Rollback backup hash mismatch for ${changed.path}.`);
    }
    validated.push({ changed, targetPath, originalBuffer });
  }

  for (const item of validated) {
    const metadata = await stat(item.targetPath);
    await atomicWrite(item.targetPath, item.originalBuffer, metadata.mode);
  }
  receipt.status = "rolled-back";
  receipt.rolledBackAt = new Date().toISOString();
  await writeFile(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
  return {
    status: "rolled-back",
    restoredFiles: validated.map((item) => item.changed.path)
  };
}
