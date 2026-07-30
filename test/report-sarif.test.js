import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { createPlan } from "../src/plan.js";
import { renderPlanHtml } from "../src/report.js";
import { planToSarif } from "../src/sarif.js";
import { canonicalJson, sha256 } from "../src/hash.js";
import { assertSeparateRoots, isWithin, toPosix } from "../src/paths.js";
import { isProbablyBinary } from "../src/files.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const exampleRoot = path.join(projectRoot, "examples", "home-assistant-config");
const renameMap = JSON.parse(
  await readFile(path.join(projectRoot, "examples", "renames.json"), "utf8")
);

test("HTML and SARIF reports preserve plan evidence", async () => {
  const plan = await createPlan(exampleRoot, renameMap);
  const html = renderPlanHtml(plan);
  assert.match(html, /hass-refactor/);
  assert.match(html, new RegExp(plan.planDigest));
  assert.match(html, /ready with manual review/);
  assert.doesNotMatch(renderPlanHtml({ ...plan, planDigest: "<bad>" }), /<bad>/);

  const sarif = planToSarif(plan);
  assert.equal(sarif.version, "2.1.0");
  assert.equal(sarif.runs[0].automationDetails.id, `hass-refactor/${plan.planDigest}`);
  assert.ok(sarif.runs[0].results.some((result) => result.ruleId === "HR001"));
  assert.ok(sarif.runs[0].results.some((result) => result.ruleId === "HR002"));
});

test("hashing and path helpers are deterministic and defensive", () => {
  assert.equal(canonicalJson({ b: 1, a: { d: 2, c: 3 } }), '{"a":{"c":3,"d":2},"b":1}');
  assert.equal(sha256("same"), sha256(Buffer.from("same")));
  assert.equal(toPosix(path.join("one", "two")), "one/two");
  assert.equal(isWithin(path.resolve("one"), path.resolve("one", "two")), true);
  assert.equal(isWithin(path.resolve("one"), path.resolve("other")), false);
  assert.throws(
    () => assertSeparateRoots(path.resolve("one"), path.resolve("one", "two")),
    /cannot contain/
  );
  assert.throws(
    () => assertSeparateRoots(path.resolve("one"), path.resolve("one")),
    /must be different/
  );
  assert.equal(isProbablyBinary(Buffer.from([1, 0, 2])), true);
  assert.equal(isProbablyBinary(Buffer.from("plain text")), false);
});
