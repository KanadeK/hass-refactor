import test from "node:test";
import assert from "node:assert/strict";
import {
  findEntityIds,
  normalizeRenameMap,
  validateEntityId
} from "../src/entity-id.js";

test("validateEntityId accepts Home Assistant entity IDs", () => {
  assert.deepEqual(validateEntityId("light.reading_lamp"), {
    ok: true,
    domain: "light",
    objectId: "reading_lamp"
  });
});

test("validateEntityId rejects malformed and oversized IDs", () => {
  for (const value of [
    "",
    "Light.lamp",
    "light",
    "light.two.dots",
    "light.bad-name",
    42,
    `sensor.${"x".repeat(260)}`
  ]) {
    assert.equal(validateEntityId(value).ok, false);
  }
});

test("findEntityIds returns bounded spans", () => {
  const text = "before light.one, sensor.two after notlight.threeish";
  assert.deepEqual(findEntityIds(text), [
    { value: "light.one", start: 7, end: 16 },
    { value: "sensor.two", start: 18, end: 28 },
    { value: "notlight.threeish", start: 35, end: 52 }
  ]);
});

test("normalizeRenameMap sorts and validates a map", () => {
  assert.deepEqual(
    normalizeRenameMap({
      "sensor.old": "sensor.new",
      "light.old": "light.new"
    }),
    {
      "light.old": "light.new",
      "sensor.old": "sensor.new"
    }
  );
});

test("normalizeRenameMap rejects unsafe maps", () => {
  assert.throws(() => normalizeRenameMap(null), /JSON object/);
  assert.throws(() => normalizeRenameMap({}), /cannot be empty/);
  assert.throws(
    () => normalizeRenameMap({ "light.old": "light.old" }),
    /does not change/
  );
  assert.throws(
    () => normalizeRenameMap({ "light.old": "sensor.new" }),
    /changes domains/
  );
  assert.throws(
    () =>
      normalizeRenameMap({
        "light.one": "light.new",
        "light.two": "light.new"
      }),
    /Multiple source/
  );
  assert.throws(
    () =>
      normalizeRenameMap({
        "light.one": "light.two",
        "light.two": "light.three"
      }),
    /also a source/
  );
  assert.throws(
    () => normalizeRenameMap({ "bad source": "light.new" }),
    /Invalid source/
  );
  assert.throws(
    () => normalizeRenameMap({ "light.old": "BAD" }),
    /Invalid target/
  );
});
