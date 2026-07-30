import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { walkFiles, isProbablyBinary } from "./files.js";
import { sha256 } from "./hash.js";
import {
  classifyFile,
  extractRegistryEntityIds,
  scanFileContent
} from "./scanner.js";

function summarize(files, occurrences, issues) {
  const byEntity = {};
  for (const occurrence of occurrences) {
    const bucket = (byEntity[occurrence.entityId] ??= {
      total: 0,
      applyable: 0,
      manual: 0
    });
    bucket.total += 1;
    if (occurrence.applyable) {
      bucket.applyable += 1;
    } else {
      bucket.manual += 1;
    }
  }
  return {
    filesInspected: files.filter((file) => !file.skipped).length,
    filesSkipped: files.filter((file) => file.skipped).length,
    occurrences: occurrences.length,
    distinctEntities: Object.keys(byEntity).length,
    errors: issues.filter((issue) => issue.severity === "error").length,
    warnings: issues.filter((issue) => issue.severity === "warning").length,
    byEntity
  };
}

export async function scanDirectory(root, options = {}) {
  const resolvedRoot = path.resolve(root);
  const rootStat = await stat(resolvedRoot).catch(() => null);
  if (!rootStat?.isDirectory()) {
    throw new Error(`Configuration root does not exist or is not a directory: ${resolvedRoot}`);
  }

  const walked = await walkFiles(resolvedRoot, options);
  const files = [];
  const occurrences = [];
  const issues = [...walked.issues];
  const registryEntityIds = new Set();

  for (const candidate of walked.files) {
    const classification = classifyFile(candidate.relativePath);
    if (!classification.supported) {
      files.push({
        path: candidate.relativePath,
        size: candidate.size,
        kind: classification.kind,
        skipped: true,
        reason: classification.kind === "secret" ? "secret-file" : "unsupported-type"
      });
      continue;
    }

    const buffer = await readFile(candidate.absolutePath);
    if (isProbablyBinary(buffer)) {
      files.push({
        path: candidate.relativePath,
        size: candidate.size,
        kind: "binary",
        skipped: true,
        reason: "binary-file"
      });
      continue;
    }

    const text = buffer.toString("utf8");
    const result = scanFileContent(candidate.relativePath, text);
    issues.push(...result.issues);
    const fileHash = sha256(buffer);
    files.push({
      path: candidate.relativePath,
      size: candidate.size,
      kind: result.classification.kind,
      applyable: result.classification.applyable ?? false,
      skipped: false,
      sha256: fileHash
    });

    if (result.classification.kind === "entity-registry" && result.parsed) {
      for (const entityId of extractRegistryEntityIds(result.parsed)) {
        registryEntityIds.add(entityId);
      }
    }
    for (const occurrence of result.occurrences) {
      occurrences.push({
        ...occurrence,
        path: candidate.relativePath,
        fileKind: result.classification.kind,
        fileSha256: fileHash
      });
    }
  }

  files.sort((left, right) => left.path.localeCompare(right.path));
  occurrences.sort(
    (left, right) =>
      left.path.localeCompare(right.path) ||
      left.start - right.start ||
      left.entityId.localeCompare(right.entityId)
  );
  issues.sort(
    (left, right) =>
      (left.path ?? "").localeCompare(right.path ?? "") ||
      left.code.localeCompare(right.code)
  );

  return {
    formatVersion: 1,
    generatedAt: new Date().toISOString(),
    root: resolvedRoot,
    files,
    occurrences,
    registryEntityIds: [...registryEntityIds].sort(),
    issues,
    summary: summarize(files, occurrences, issues)
  };
}
