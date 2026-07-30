# Architecture

## Goal

hass-refactor turns an explicit entity rename map and a Home Assistant
configuration export into a reviewable, copy-only migration transaction.

It deliberately separates three states:

1. **observed** — an exact identifier occurred at a location;
2. **applyable** — the adapter can replace that exact span without restructuring
   the file;
3. **complete** — Home Assistant-side and report-only references have also been
   reviewed by the operator.

The tool never equates the first two states with the third.

## Flow

```mermaid
flowchart LR
  A["Exported config"] --> B["Sorted file walk"]
  B --> C["Format classifier"]
  C --> D["Exact identifier scanner"]
  D --> E["Registry collision checks"]
  E --> F["Deterministic plan"]
  F --> G["Hash recheck"]
  G --> H["New migration copy"]
  H --> I["Atomic span replacements"]
  I --> J["Receipt and originals"]
  J --> K["Verification or rollback"]
```

## Modules

| Module | Responsibility |
| --- | --- |
| `entity-id.js` | Entity grammar, bounded token search, strict rename-map validation |
| `files.js` | Deterministic walk, size and binary guards, symlink reporting |
| `scanner.js` | YAML comment/block handling, JSON parse gate, adapter classification |
| `scan.js` | File hashes, registry inventory, stable ordering, scan summary |
| `plan.js` | Collision analysis, automatic/manual split, deterministic digest |
| `transaction.js` | New-copy creation, span replacement, receipt, verify, rollback |
| `report.js` | Static local HTML plan |
| `sarif.js` | GitHub code-scanning compatible evidence |
| `cli.js` | Commands, exit codes, filesystem artifact routing |

## Core invariants

### The source is immutable

`applyPlan` validates that source and target are distinct and neither contains
the other. It requires a nonexistent target and writes only there.

### A plan is tied to bytes

Each automatic operation stores the source file SHA-256 and exact start/end
spans. Apply re-hashes every changed source file before creating the copy and
verifies the expected source token at each span.

### Replacement is structure-preserving

Automatic adapters replace only entity-ID bytes. They do not reserialize YAML
or JSON, so comments, anchors, ordering, indentation, and unrelated whitespace
remain unchanged.

JSON must parse before it becomes applyable. YAML comments are excluded while
quoted values and block scalars remain visible.

### Risky formats stay report-only

`.storage` is an implementation detail of a running Home Assistant instance.
Program source can build IDs dynamically. Both are scanned for evidence but not
modified.

### Rollback is all-or-nothing at validation time

Before restoring the first file, rollback validates every current after-hash
and every saved original before-hash. A mismatch aborts before any restore.

## Plan digest

The digest covers:

- normalized mapping;
- sorted file operations and byte spans;
- report-only references;
- Home Assistant registry actions;
- blockers.

It excludes timestamps and absolute source paths. Repeating a plan on identical
bytes yields the same digest.

## Trust boundary

hass-refactor does not:

- connect to Home Assistant;
- accept or store a Home Assistant token;
- make network requests;
- decrypt backup archives;
- evaluate Jinja, Python, JavaScript, or Node-RED functions;
- validate a Home Assistant restart;
- modify entity registry storage.

Those limits are part of the product, not missing UI.
