import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  appendFile,
  cp,
  mkdtemp,
  readFile,
  stat,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { createPlan } from "../src/plan.js";
import {
  applyPlan,
  rollbackReceipt,
  verifyApplied
} from "../src/transaction.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureRoot = path.join(projectRoot, "examples", "home-assistant-config");
const renameMap = JSON.parse(
  await readFile(path.join(projectRoot, "examples", "renames.json"), "utf8")
);

async function freshFixture(prefix) {
  const root = await mkdtemp(path.join(tmpdir(), prefix));
  const source = path.join(root, "source");
  await cp(fixtureRoot, source, { recursive: true });
  return { root, source, target: path.join(root, "target") };
}

test("apply creates a verified copy and rollback restores changed files", async () => {
  const { source, target } = await freshFixture("hass-refactor-apply-");
  const original = await readFile(path.join(source, "automations.yaml"), "utf8");
  const plan = await createPlan(source, renameMap);
  const applied = await applyPlan(plan, source, target);

  assert.equal(await readFile(path.join(source, "automations.yaml"), "utf8"), original);
  const migrated = await readFile(path.join(target, "automations.yaml"), "utf8");
  assert.doesNotMatch(migrated, /light\.lounge_lamp/);
  assert.match(migrated, /light\.reading_lamp/);
  assert.equal(
    await readFile(path.join(target, "secrets.yaml"), "utf8"),
    await readFile(path.join(source, "secrets.yaml"), "utf8")
  );
  assert.equal((await stat(applied.receiptPath)).isFile(), true);

  const verification = await verifyApplied(plan, target);
  assert.equal(verification.status, "passed-with-manual-review");
  assert.equal(verification.failures.length, 0);
  assert.ok(verification.remainingManualReferences.length > 0);

  const rolledBack = await rollbackReceipt(applied.receiptPath, target);
  assert.equal(rolledBack.restoredFiles.length, plan.operations.length);
  assert.equal(await readFile(path.join(target, "automations.yaml"), "utf8"), original);
  await assert.rejects(
    rollbackReceipt(applied.receiptPath, target),
    /not "applied"/
  );
});

test("apply refuses source drift, blocked plans, nested targets, and existing targets", async () => {
  const first = await freshFixture("hass-refactor-refuse-");
  const plan = await createPlan(first.source, renameMap);
  await appendFile(path.join(first.source, "automations.yaml"), "\n# drift\n");
  await assert.rejects(applyPlan(plan, first.source, first.target), /Source drift/);

  const second = await freshFixture("hass-refactor-existing-");
  const secondPlan = await createPlan(second.source, renameMap);
  await writeFile(second.target, "occupied");
  await assert.rejects(
    applyPlan(secondPlan, second.source, second.target),
    /Target already exists/
  );
  await assert.rejects(
    applyPlan(secondPlan, second.source, path.join(second.source, "child")),
    /cannot contain/
  );

  const blocked = { ...secondPlan, status: "blocked", blockers: [{}] };
  await assert.rejects(
    applyPlan(blocked, second.source, path.join(second.root, "blocked")),
    /Blocked plans/
  );
});

test("verification and rollback detect target drift", async () => {
  const { source, target } = await freshFixture("hass-refactor-drift-");
  const plan = await createPlan(source, renameMap);
  const applied = await applyPlan(plan, source, target);
  await appendFile(path.join(target, "automations.yaml"), "\n# user edit\n");

  const verification = await verifyApplied(plan, target);
  assert.equal(verification.status, "failed");
  assert.ok(verification.failures.some((item) => item.code === "target-drift"));
  await assert.rejects(
    rollbackReceipt(applied.receiptPath, target),
    /changed after apply/
  );
});
