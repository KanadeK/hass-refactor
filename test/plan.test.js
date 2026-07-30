import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createPlan } from "../src/plan.js";
import { scanDirectory } from "../src/scan.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exampleRoot = path.join(projectRoot, "examples", "home-assistant-config");
const renameMap = JSON.parse(
  await readFile(path.join(projectRoot, "examples", "renames.json"), "utf8")
);

test("example scan and plan exercise automatic and manual adapters", async () => {
  const scan = await scanDirectory(exampleRoot);
  assert.equal(scan.summary.errors, 0);
  assert.equal(scan.registryEntityIds.length, 2);
  assert.equal(scan.files.find((file) => file.path === "secrets.yaml").skipped, true);

  const first = await createPlan(exampleRoot, renameMap, { scan });
  const second = await createPlan(exampleRoot, renameMap);
  assert.equal(first.planDigest, second.planDigest);
  assert.equal(first.status, "ready-with-manual-review");
  assert.equal(first.summary.changedFiles, 8);
  assert.equal(first.summary.automaticReplacements, 16);
  assert.equal(first.summary.manualReferences, 4);
  assert.equal(first.blockers.length, 0);
  assert.ok(first.registryActions.every((action) => action.sourceRegistered));
});

test("plan blocks an existing registry target", async () => {
  const plan = await createPlan(exampleRoot, {
    "light.lounge_lamp": "light.lounge_lamp_existing"
  });
  assert.equal(plan.blockers.length, 0);

  const collision = await createPlan(exampleRoot, {
    "light.lounge_lamp": "light.lounge_lamp"
  }).catch((error) => error);
  assert.match(collision.message, /does not change/);
});

test("plan reports missing sources and invalid JSON", async () => {
  const temporary = await mkdtemp(path.join(tmpdir(), "hass-refactor-plan-"));
  await mkdir(path.join(temporary, ".storage"));
  await writeFile(path.join(temporary, "broken.json"), '{"bad":');
  await writeFile(
    path.join(temporary, ".storage", "core.entity_registry"),
    '{"data":{"entities":[]}}'
  );

  const plan = await createPlan(temporary, {
    "light.missing": "light.replacement"
  });
  assert.equal(plan.status, "blocked");
  assert.ok(plan.blockers.some((item) => item.code === "invalid-json"));
  assert.ok(plan.warnings.some((item) => item.code === "source-not-found"));
});

test("plan detects a target registered under a different source", async () => {
  const temporary = await mkdtemp(path.join(tmpdir(), "hass-refactor-collision-"));
  await mkdir(path.join(temporary, ".storage"));
  await writeFile(
    path.join(temporary, ".storage", "core.entity_registry"),
    JSON.stringify({
      data: {
        entities: [
          { entity_id: "light.old" },
          { entity_id: "light.taken" }
        ]
      }
    })
  );
  await writeFile(path.join(temporary, "config.yaml"), "entity_id: light.old\n");
  const plan = await createPlan(temporary, { "light.old": "light.taken" });
  assert.equal(plan.status, "blocked");
  assert.ok(
    plan.blockers.some((item) => item.code === "registry-target-collision")
  );
});
