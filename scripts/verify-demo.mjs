import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createPlan } from "../src/plan.js";
import { applyPlan, verifyApplied } from "../src/transaction.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "examples", "home-assistant-config");
const mapping = JSON.parse(
  await readFile(path.join(root, "examples", "renames.json"), "utf8")
);
const temporary = await mkdtemp(path.join(tmpdir(), "hass-refactor-demo-"));
const target = path.join(temporary, "migrated");
const original = await readFile(path.join(source, "automations.yaml"), "utf8");
const plan = await createPlan(source, mapping);
assert.equal(plan.blockers.length, 0);
assert.equal(plan.summary.automaticReplacements, 16);
assert.equal(plan.summary.changedFiles, 8);
assert.equal(plan.summary.manualReferences, 4);

const applied = await applyPlan(plan, source, target);
const verification = await verifyApplied(plan, target);
assert.equal(verification.status, "passed-with-manual-review");
assert.equal(verification.failures.length, 0);
assert.equal(await readFile(path.join(source, "automations.yaml"), "utf8"), original);
assert.notEqual(
  await readFile(path.join(target, "automations.yaml"), "utf8"),
  original
);
assert.equal(applied.receipt.changedFiles.length, 8);
process.stdout.write(
  `Demo verified: ${plan.summary.automaticReplacements} replacements, ${applied.receipt.changedFiles.length} changed files, source unchanged.\n`
);
