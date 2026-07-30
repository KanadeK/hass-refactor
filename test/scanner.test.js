import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyFile,
  extractRegistryEntityIds,
  scanFileContent
} from "../src/scanner.js";

test("YAML scanning ignores comments and preserves block/template references", () => {
  const yaml = [
    "# light.comment_only",
    "entity_id: light.real # light.trailing_comment",
    "quoted: 'sensor.quoted # not a comment'",
    "message: >-",
    "  {{ states('sensor.block_value') }} # literal block content",
    "next: switch.final",
    ""
  ].join("\n");
  const result = scanFileContent("automations.yaml", yaml);
  assert.deepEqual(
    result.occurrences.map((item) => [item.entityId, item.context]),
    [
      ["light.real", "yaml-structured"],
      ["sensor.quoted", "yaml-structured"],
      ["sensor.block_value", "yaml-block-scalar"],
      ["switch.final", "yaml-structured"]
    ]
  );
  assert.ok(result.occurrences.every((item) => item.applyable));
});

test("JSON files are parsed before references become applyable", () => {
  const valid = scanFileContent(
    "nodered/flows.json",
    '{"entity":"light.kitchen"}'
  );
  assert.equal(valid.classification.kind, "node-red-json");
  assert.equal(valid.occurrences[0].entityId, "light.kitchen");
  assert.equal(valid.occurrences[0].applyable, true);

  const invalid = scanFileContent("bad.json", '{"entity":');
  assert.equal(invalid.occurrences.length, 0);
  assert.equal(invalid.issues[0].code, "invalid-json");
});

test("storage and source code are report-only", () => {
  const storage = scanFileContent(
    ".storage/lovelace.test",
    '{"entity":"light.storage"}'
  );
  const code = scanFileContent("apps/demo.py", 'lamp = "light.code"\n');
  assert.equal(storage.occurrences[0].applyable, false);
  assert.equal(storage.occurrences[0].context, "ha-storage");
  assert.equal(code.occurrences[0].applyable, false);
});

test("classification skips secrets and unsupported files", () => {
  assert.deepEqual(classifyFile("secrets.yaml"), {
    kind: "secret",
    supported: false,
    skipped: true
  });
  assert.equal(classifyFile("image.png").kind, "unscanned");
  assert.equal(classifyFile("templates/status.j2").kind, "template");
  assert.equal(classifyFile("events.jsonl").applyable, false);
});

test("registry entity IDs are extracted recursively and de-duplicated", () => {
  assert.deepEqual(
    extractRegistryEntityIds({
      data: {
        entities: [
          { entity_id: "light.one" },
          { nested: { entity_id: "sensor.two" } },
          { entity_id: "light.one" }
        ]
      }
    }),
    ["light.one", "sensor.two"]
  );
  assert.deepEqual(extractRegistryEntityIds(null), []);
});
