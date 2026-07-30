import path from "node:path";
import { findEntityIds } from "./entity-id.js";

const YAML_EXTENSIONS = new Set([".yaml", ".yml"]);
const TEMPLATE_EXTENSIONS = new Set([".jinja", ".j2", ".tmpl"]);
const REPORT_ONLY_EXTENSIONS = new Set([
  ".py",
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".md",
  ".txt"
]);

function lineStartsFor(text) {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\n") {
      starts.push(index + 1);
    }
  }
  return starts;
}

function locate(starts, offset) {
  let low = 0;
  let high = starts.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (starts[middle] <= offset) {
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  const lineIndex = Math.max(0, high);
  return {
    line: lineIndex + 1,
    column: offset - starts[lineIndex] + 1
  };
}

function commentStart(line) {
  let singleQuoted = false;
  let doubleQuoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (singleQuoted) {
      if (character === "'" && line[index + 1] === "'") {
        index += 1;
      } else if (character === "'") {
        singleQuoted = false;
      }
      continue;
    }
    if (doubleQuoted) {
      if (character === "\\") {
        index += 1;
      } else if (character === '"') {
        doubleQuoted = false;
      }
      continue;
    }
    if (character === "'") {
      singleQuoted = true;
    } else if (character === '"') {
      doubleQuoted = true;
    } else if (
      character === "#" &&
      (index === 0 || /\s/.test(line[index - 1]))
    ) {
      return index;
    }
  }
  return -1;
}

function yamlSegments(text) {
  const segments = [];
  let offset = 0;
  let blockBaseIndent = null;
  const lines = text.match(/[^\n]*(?:\n|$)/g) ?? [];

  for (const rawLine of lines) {
    if (!rawLine) {
      continue;
    }
    const line = rawLine.endsWith("\n") ? rawLine.slice(0, -1) : rawLine;
    const lineWithoutCarriageReturn = line.endsWith("\r") ? line.slice(0, -1) : line;
    const trimmed = lineWithoutCarriageReturn.trim();
    const indent = lineWithoutCarriageReturn.match(/^\s*/)?.[0].length ?? 0;

    if (
      blockBaseIndent !== null &&
      (trimmed === "" || indent > blockBaseIndent)
    ) {
      segments.push({
        text: lineWithoutCarriageReturn,
        start: offset,
        context: "yaml-block-scalar"
      });
      offset += rawLine.length;
      continue;
    }
    blockBaseIndent = null;

    const comment = commentStart(lineWithoutCarriageReturn);
    const visible =
      comment === -1
        ? lineWithoutCarriageReturn
        : lineWithoutCarriageReturn.slice(0, comment);
    segments.push({
      text: visible,
      start: offset,
      context:
        visible.includes("{{") || visible.includes("{%")
          ? "yaml-template"
          : "yaml-structured"
    });

    if (/:\s*[|>][+-]?[1-9]?\s*$/.test(visible)) {
      blockBaseIndent = indent;
    }
    offset += rawLine.length;
  }
  return segments;
}

function occurrencesFromSegments(segments, text, defaults) {
  const starts = lineStartsFor(text);
  const occurrences = [];
  for (const segment of segments) {
    for (const match of findEntityIds(segment.text)) {
      const start = segment.start + match.start;
      occurrences.push({
        entityId: match.value,
        start,
        end: segment.start + match.end,
        ...locate(starts, start),
        context: segment.context ?? defaults.context,
        applyable: defaults.applyable
      });
    }
  }
  return occurrences;
}

function wholeTextOccurrences(text, defaults) {
  return occurrencesFromSegments(
    [{ text, start: 0, context: defaults.context }],
    text,
    defaults
  );
}

function isStoragePath(relativePath) {
  return relativePath === ".storage" || relativePath.startsWith(".storage/");
}

export function classifyFile(relativePath) {
  const normalized = relativePath.replaceAll("\\", "/");
  const base = path.posix.basename(normalized).toLowerCase();
  const extension = path.posix.extname(base);

  if (base === "secrets.yaml" || base === "secrets.yml") {
    return { kind: "secret", supported: false, skipped: true };
  }
  if (isStoragePath(normalized)) {
    return {
      kind: base === "core.entity_registry" ? "entity-registry" : "ha-storage",
      supported: true,
      applyable: false,
      parser: "json"
    };
  }
  if (extension === ".json" || extension === ".jsonl") {
    const isNodeRed =
      /(^|\/)(node-?red)(\/|$)/i.test(normalized) || /^flows.*\.json$/i.test(base);
    return {
      kind: isNodeRed ? "node-red-json" : "json",
      supported: true,
      applyable: extension === ".json",
      parser: extension === ".json" ? "json" : "text"
    };
  }
  if (YAML_EXTENSIONS.has(extension)) {
    return { kind: "yaml", supported: true, applyable: true, parser: "yaml" };
  }
  if (TEMPLATE_EXTENSIONS.has(extension)) {
    return { kind: "template", supported: true, applyable: true, parser: "text" };
  }
  if (REPORT_ONLY_EXTENSIONS.has(extension)) {
    return {
      kind: "code-or-documentation",
      supported: true,
      applyable: false,
      parser: "text"
    };
  }
  return { kind: "unscanned", supported: false, skipped: true };
}

export function scanFileContent(relativePath, text) {
  const classification = classifyFile(relativePath);
  const issues = [];
  if (!classification.supported) {
    return { classification, occurrences: [], issues, parsed: null };
  }

  let parsed = null;
  if (classification.parser === "json") {
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      issues.push({
        severity: "error",
        code: "invalid-json",
        path: relativePath,
        message: error instanceof Error ? error.message : String(error)
      });
      return { classification, occurrences: [], issues, parsed: null };
    }
  }

  let occurrences;
  if (classification.parser === "yaml") {
    occurrences = occurrencesFromSegments(yamlSegments(text), text, {
      applyable: classification.applyable,
      context: "yaml-structured"
    });
  } else {
    occurrences = wholeTextOccurrences(text, {
      applyable: classification.applyable,
      context:
        classification.kind === "entity-registry"
          ? "entity-registry"
          : classification.kind === "ha-storage"
            ? "ha-storage"
            : classification.kind
    });
  }

  return { classification, occurrences, issues, parsed };
}

export function extractRegistryEntityIds(parsed) {
  const ids = new Set();
  const seen = new Set();

  function visit(value) {
    if (!value || typeof value !== "object" || seen.has(value)) {
      return;
    }
    seen.add(value);
    if (typeof value.entity_id === "string") {
      ids.add(value.entity_id);
    }
    if (Array.isArray(value)) {
      for (const child of value) {
        visit(child);
      }
    } else {
      for (const child of Object.values(value)) {
        visit(child);
      }
    }
  }

  visit(parsed);
  return [...ids].sort();
}
