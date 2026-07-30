import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { scanDirectory } from "./scan.js";
import { createPlan } from "./plan.js";
import { renderPlanHtml } from "./report.js";
import { planToSarif } from "./sarif.js";
import { applyPlan, rollbackReceipt, verifyApplied } from "./transaction.js";

const VERSION = "0.1.0";
const HELP = `hass-refactor ${VERSION}

Know exactly what breaks before renaming a Home Assistant entity.

Usage:
  hass-refactor scan <config-dir> [--json scan.json]
  hass-refactor plan <config-dir> --map renames.json --out plan.json
                      [--html report.html] [--sarif results.sarif]
  hass-refactor apply <plan.json> [--source config-dir] --out migrated-dir
  hass-refactor verify <plan.json> --target migrated-dir [--json verify.json]
  hass-refactor rollback <receipt.json> --target migrated-dir
  hass-refactor demo [--out new-demo-dir]

Exit codes:
  0  command completed successfully
  1  invalid arguments, I/O failure, or malformed input
  2  a plan or scan contains blockers
  3  post-apply verification failed

Safety:
  apply never edits the source directory. The target must not already exist.
  .storage files and source code are report-only; rename entities through
  Home Assistant itself, never by editing .storage.
`;

function parseArguments(tokens) {
  const positionals = [];
  const flags = {};
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }
    const equals = token.indexOf("=");
    if (equals !== -1) {
      flags[token.slice(2, equals)] = token.slice(equals + 1);
      continue;
    }
    const name = token.slice(2);
    const next = tokens[index + 1];
    if (next !== undefined && !next.startsWith("--")) {
      flags[name] = next;
      index += 1;
    } else {
      flags[name] = true;
    }
  }
  return { positionals, flags };
}

function requiredString(flags, name) {
  const value = flags[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`--${name} requires a value.`);
  }
  return value;
}

function optionalString(flags, name) {
  const value = flags[name];
  if (value === undefined) {
    return null;
  }
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`--${name} requires a value.`);
  }
  return value;
}

async function readJson(filePath) {
  try {
    return JSON.parse(await readFile(path.resolve(filePath), "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot read JSON from ${filePath}: ${message}`);
  }
}

async function writeText(filePath, text) {
  const resolved = path.resolve(filePath);
  await mkdir(path.dirname(resolved), { recursive: true });
  await writeFile(resolved, text);
  return resolved;
}

async function writeJson(filePath, value) {
  return writeText(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function scanSummary(scan) {
  const summary = scan.summary;
  return [
    `Inspected ${summary.filesInspected} file(s); skipped ${summary.filesSkipped}.`,
    `Found ${summary.occurrences} reference(s) to ${summary.distinctEntities} entity ID(s).`,
    `Issues: ${summary.errors} error(s), ${summary.warnings} warning(s).`
  ].join("\n");
}

function planSummary(plan) {
  return [
    `Plan ${plan.planDigest}`,
    `Status: ${plan.status}`,
    `Mappings: ${plan.summary.mappings}`,
    `Automatic replacements: ${plan.summary.automaticReplacements} in ${plan.summary.changedFiles} file(s)`,
    `Manual references: ${plan.summary.manualReferences}`,
    `Blockers: ${plan.summary.blockers}`
  ].join("\n");
}

async function commandScan(positionals, flags) {
  const root = positionals[0];
  if (!root) {
    throw new Error("scan requires <config-dir>.");
  }
  const scan = await scanDirectory(root);
  const jsonPath = optionalString(flags, "json");
  if (jsonPath) {
    process.stdout.write(`Scan JSON: ${await writeJson(jsonPath, scan)}\n`);
  }
  process.stdout.write(`${scanSummary(scan)}\n`);
  return scan.summary.errors > 0 ? 2 : 0;
}

async function commandPlan(positionals, flags) {
  const root = positionals[0];
  if (!root) {
    throw new Error("plan requires <config-dir>.");
  }
  const mapPath = requiredString(flags, "map");
  const outputPath = requiredString(flags, "out");
  const plan = await createPlan(root, await readJson(mapPath));
  process.stdout.write(`Plan JSON: ${await writeJson(outputPath, plan)}\n`);

  const htmlPath = optionalString(flags, "html");
  if (htmlPath) {
    process.stdout.write(
      `HTML report: ${await writeText(htmlPath, renderPlanHtml(plan))}\n`
    );
  }
  const sarifPath = optionalString(flags, "sarif");
  if (sarifPath) {
    process.stdout.write(
      `SARIF report: ${await writeJson(sarifPath, planToSarif(plan))}\n`
    );
  }
  process.stdout.write(`${planSummary(plan)}\n`);
  return plan.blockers.length > 0 ? 2 : 0;
}

async function commandApply(positionals, flags) {
  const planPath = positionals[0];
  if (!planPath) {
    throw new Error("apply requires <plan.json>.");
  }
  const plan = await readJson(planPath);
  const source = optionalString(flags, "source") ?? plan.sourceRoot;
  if (!source) {
    throw new Error("--source is required because this plan has no sourceRoot.");
  }
  const target = requiredString(flags, "out");
  const result = await applyPlan(plan, source, target);
  process.stdout.write(
    `Applied ${result.receipt.changedFiles.length} file(s) to ${result.receipt.targetRoot}.\nReceipt: ${result.receiptPath}\n`
  );
  return 0;
}

async function commandVerify(positionals, flags) {
  const planPath = positionals[0];
  if (!planPath) {
    throw new Error("verify requires <plan.json>.");
  }
  const target = requiredString(flags, "target");
  const verification = await verifyApplied(await readJson(planPath), target);
  const jsonPath = optionalString(flags, "json");
  if (jsonPath) {
    process.stdout.write(
      `Verification JSON: ${await writeJson(jsonPath, verification)}\n`
    );
  }
  process.stdout.write(
    `Verification: ${verification.status}; ${verification.failures.length} failure(s), ${verification.remainingManualReferences.length} manual reference(s).\n`
  );
  return verification.failures.length > 0 ? 3 : 0;
}

async function commandRollback(positionals, flags) {
  const receiptPath = positionals[0];
  if (!receiptPath) {
    throw new Error("rollback requires <receipt.json>.");
  }
  const target = requiredString(flags, "target");
  const result = await rollbackReceipt(receiptPath, target);
  process.stdout.write(
    `Rollback complete: restored ${result.restoredFiles.length} file(s).\n`
  );
  return 0;
}

async function commandDemo(flags) {
  const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
  const exampleRoot = path.resolve(
    moduleDirectory,
    "..",
    "examples",
    "home-assistant-config"
  );
  const mapPath = path.resolve(moduleDirectory, "..", "examples", "renames.json");
  const defaultTarget = path.resolve(
    ".tmp",
    `hass-refactor-demo-${Date.now()}-${process.pid}`
  );
  const target = path.resolve(optionalString(flags, "out") ?? defaultTarget);
  const artifactsBase = `${target}-artifacts`;
  const plan = await createPlan(exampleRoot, await readJson(mapPath));
  const planPath = await writeJson(`${artifactsBase}.plan.json`, plan);
  await writeText(`${artifactsBase}.report.html`, renderPlanHtml(plan));
  await writeJson(`${artifactsBase}.sarif`, planToSarif(plan));
  const applied = await applyPlan(plan, exampleRoot, target);
  const verification = await verifyApplied(plan, target);
  await writeJson(`${artifactsBase}.verify.json`, verification);
  process.stdout.write(
    `${planSummary(plan)}\nDemo target: ${target}\nPlan: ${planPath}\nReceipt: ${applied.receiptPath}\nVerification: ${verification.status}\n`
  );
  return verification.failures.length > 0 ? 3 : 0;
}

export async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === "help" || command === "--help" || command === "-h") {
    process.stdout.write(HELP);
    return 0;
  }
  if (command === "--version" || command === "-v" || command === "version") {
    process.stdout.write(`${VERSION}\n`);
    return 0;
  }

  const { positionals, flags } = parseArguments(rest);
  switch (command) {
    case "scan":
      return commandScan(positionals, flags);
    case "plan":
      return commandPlan(positionals, flags);
    case "apply":
      return commandApply(positionals, flags);
    case "verify":
      return commandVerify(positionals, flags);
    case "rollback":
      return commandRollback(positionals, flags);
    case "demo":
      return commandDemo(flags);
    default:
      throw new Error(`Unknown command "${command}". Run hass-refactor --help.`);
  }
}
