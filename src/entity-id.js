const ENTITY_SOURCE = "[a-z][a-z0-9_]*\\.[a-z0-9_]+";
const ENTITY_ID = new RegExp(`^${ENTITY_SOURCE}$`);

export function validateEntityId(value) {
  if (typeof value !== "string" || !ENTITY_ID.test(value) || value.length > 255) {
    return {
      ok: false,
      reason:
        "Entity IDs must be lowercase domain.object_id values containing only letters, digits, and underscores."
    };
  }

  const [domain, objectId] = value.split(".");
  if (!domain || !objectId) {
    return { ok: false, reason: "Entity IDs require exactly one domain separator." };
  }
  return { ok: true, domain, objectId };
}

export function findEntityIds(text) {
  const expression = new RegExp(
    `(^|[^a-z0-9_])(${ENTITY_SOURCE})(?=$|[^a-z0-9_])`,
    "gm"
  );
  const matches = [];
  let match;

  while ((match = expression.exec(text)) !== null) {
    const prefixLength = match[1].length;
    const start = match.index + prefixLength;
    const value = match[2];
    matches.push({ value, start, end: start + value.length });
    if (match[0].length === 0) {
      expression.lastIndex += 1;
    }
  }
  return matches;
}

export function normalizeRenameMap(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Rename map must be a JSON object of old_entity_id to new_entity_id.");
  }

  const entries = Object.entries(input).sort(([left], [right]) =>
    left.localeCompare(right)
  );
  if (entries.length === 0) {
    throw new Error("Rename map cannot be empty.");
  }

  const sources = new Set(entries.map(([source]) => source));
  const targets = new Set();
  const normalized = {};

  for (const [source, target] of entries) {
    const sourceResult = validateEntityId(source);
    const targetResult = validateEntityId(target);
    if (!sourceResult.ok) {
      throw new Error(`Invalid source entity ID "${source}": ${sourceResult.reason}`);
    }
    if (!targetResult.ok) {
      throw new Error(`Invalid target entity ID "${target}": ${targetResult.reason}`);
    }
    if (source === target) {
      throw new Error(`Rename "${source}" does not change the entity ID.`);
    }
    if (sourceResult.domain !== targetResult.domain) {
      throw new Error(
        `Rename "${source}" -> "${target}" changes domains; Home Assistant entity renames must keep the domain.`
      );
    }
    if (targets.has(target)) {
      throw new Error(`Multiple source entity IDs target "${target}".`);
    }
    if (sources.has(target)) {
      throw new Error(
        `Rename target "${target}" is also a source; chained and cyclic rename maps are intentionally rejected.`
      );
    }
    targets.add(target);
    normalized[source] = target;
  }

  return normalized;
}
