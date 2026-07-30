import { canonicalJson, sha256 } from "./hash.js";
import { normalizeRenameMap } from "./entity-id.js";
import { scanDirectory } from "./scan.js";

function issueFromScan(issue) {
  return {
    code: issue.code,
    severity: issue.severity,
    path: issue.path ?? null,
    message: issue.message
  };
}

export async function createPlan(root, renameInput, options = {}) {
  const mapping = normalizeRenameMap(renameInput);
  const scan = options.scan ?? (await scanDirectory(root, options));
  const registry = new Set(scan.registryEntityIds);
  const operationsByPath = new Map();
  const manualReferences = [];
  const registryActions = [];
  const blockers = scan.issues
    .filter((issue) => issue.severity === "error")
    .map(issueFromScan);
  const warnings = scan.issues
    .filter((issue) => issue.severity === "warning")
    .map(issueFromScan);
  const analyses = [];

  for (const [source, target] of Object.entries(mapping)) {
    const matching = scan.occurrences.filter(
      (occurrence) => occurrence.entityId === source
    );
    const applyable = matching.filter((occurrence) => occurrence.applyable);
    const manual = matching.filter((occurrence) => !occurrence.applyable);
    const sourceRegistered = registry.has(source);
    const targetRegistered = registry.has(target);

    if (targetRegistered) {
      blockers.push({
        code: "registry-target-collision",
        severity: "error",
        path: ".storage/core.entity_registry",
        message: `Target entity "${target}" already exists in the exported entity registry.`
      });
    }
    if (!sourceRegistered) {
      warnings.push({
        code: "source-not-in-registry",
        severity: "warning",
        path: ".storage/core.entity_registry",
        message: `Source entity "${source}" was not found in the exported registry; it may be YAML-only or the export may be incomplete.`
      });
    }
    if (matching.length === 0 && !sourceRegistered) {
      warnings.push({
        code: "source-not-found",
        severity: "warning",
        path: null,
        message: `Source entity "${source}" was not found in any inspected file.`
      });
    }

    for (const occurrence of applyable) {
      let operation = operationsByPath.get(occurrence.path);
      if (!operation) {
        operation = {
          path: occurrence.path,
          kind: occurrence.fileKind,
          beforeSha256: occurrence.fileSha256,
          replacements: []
        };
        operationsByPath.set(occurrence.path, operation);
      }
      operation.replacements.push({
        source,
        target,
        start: occurrence.start,
        end: occurrence.end,
        line: occurrence.line,
        column: occurrence.column,
        context: occurrence.context
      });
    }

    for (const occurrence of manual) {
      manualReferences.push({
        source,
        target,
        path: occurrence.path,
        line: occurrence.line,
        column: occurrence.column,
        context: occurrence.context,
        kind: occurrence.fileKind
      });
    }

    registryActions.push({
      source,
      target,
      sourceRegistered,
      action: "rename-in-home-assistant",
      note:
        "Rename through Home Assistant Settings or the config/entity_registry/update WebSocket command; never edit .storage directly."
    });
    analyses.push({
      source,
      target,
      sourceRegistered,
      targetRegistered,
      totalReferences: matching.length,
      automaticReferences: applyable.length,
      manualReferences: manual.length
    });
  }

  const operations = [...operationsByPath.values()]
    .map((operation) => ({
      ...operation,
      replacements: operation.replacements.sort(
        (left, right) => left.start - right.start
      )
    }))
    .sort((left, right) => left.path.localeCompare(right.path));

  manualReferences.sort(
    (left, right) =>
      left.path.localeCompare(right.path) ||
      left.line - right.line ||
      left.column - right.column
  );
  blockers.sort(
    (left, right) =>
      (left.path ?? "").localeCompare(right.path ?? "") ||
      left.code.localeCompare(right.code)
  );
  warnings.sort(
    (left, right) =>
      (left.path ?? "").localeCompare(right.path ?? "") ||
      left.code.localeCompare(right.code)
  );

  if (manualReferences.length > 0) {
    warnings.push({
      code: "manual-references-remain",
      severity: "warning",
      path: null,
      message: `${manualReferences.length} reference(s) are report-only and require Home Assistant or source-level review.`
    });
  }

  const digestInput = {
    formatVersion: 1,
    mapping,
    operations,
    manualReferences,
    registryActions,
    blockers
  };
  const planDigest = sha256(canonicalJson(digestInput));
  const automaticReplacements = operations.reduce(
    (total, operation) => total + operation.replacements.length,
    0
  );

  return {
    formatVersion: 1,
    generatedAt: new Date().toISOString(),
    sourceRoot: scan.root,
    planDigest,
    status:
      blockers.length > 0
        ? "blocked"
        : manualReferences.length > 0
          ? "ready-with-manual-review"
          : "ready",
    mapping,
    analyses,
    operations,
    manualReferences,
    registryActions,
    blockers,
    warnings,
    scanIssues: scan.issues.map(issueFromScan),
    summary: {
      mappings: Object.keys(mapping).length,
      changedFiles: operations.length,
      automaticReplacements,
      manualReferences: manualReferences.length,
      registryActions: registryActions.length,
      blockers: blockers.length,
      warnings: warnings.length
    }
  };
}
