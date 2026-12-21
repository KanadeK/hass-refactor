![hass-refactor: offline, copy-only, hash-guarded, reversible](docs/hero.svg)

# hass-refactor

[![CI](https://github.com/KanadeK/hass-refactor/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/hass-refactor/actions/workflows/ci.yml)
[![CodeQL](https://github.com/KanadeK/hass-refactor/actions/workflows/codeql.yml/badge.svg)](https://github.com/KanadeK/hass-refactor/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/KanadeK/hass-refactor)](https://github.com/KanadeK/hass-refactor/releases)
[![Node 20+](https://img.shields.io/badge/node-%3E%3D20-336633)](package.json)
[![zero dependencies](https://img.shields.io/badge/runtime_dependencies-0-0b6b50)](package-lock.json)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

**Know exactly what breaks before renaming a Home Assistant entity.**

hass-refactor scans an exported Home Assistant configuration, finds references to
the entity IDs you intend to rename, blocks known collisions, creates a
hash-guarded migration plan, applies safe replacements to a **new copy**, and
produces a receipt that can be verified or rolled back.

[中文说明](README.zh-CN.md) · [Architecture](docs/ARCHITECTURE.md) ·
[Research](docs/RESEARCH.md) · [Safety model](docs/SAFETY.md) ·
[Troubleshooting](docs/TROUBLESHOOTING.md)

## Why this exists

Renaming `light.lounge_lamp` looks trivial until the ID is embedded in YAML
automations, Lovelace dashboards, Jinja templates, Node-RED flows, ESPHome
imports, AppDaemon source, and Home Assistant's storage-mode configuration.
Home Assistant users have repeatedly described this as an IDE-style refactor
problem, while Home Assistant itself warns that manual dashboard references may
need updating.

Existing tools can manage entities inside a running installation. hass-refactor
serves a different safety boundary:

- it runs offline against a directory you choose;
- it never needs a Home Assistant token;
- it never edits the source directory or `.storage`;
- it refuses stale plans using SHA-256 file fingerprints;
- it preserves original changed files inside the migration copy;
- it exports JSON, static HTML, and SARIF evidence.

The bounded novelty and competitor research are documented in
[docs/RESEARCH.md](docs/RESEARCH.md). No project can honestly guarantee stars;
the repository is designed for a large, current community pain and for a
one-command, independently verifiable first experience.

## Five-minute proof

Requirements: Node.js 20 or newer. There are no runtime or development
dependencies.

```bash
git clone https://github.com/KanadeK/hass-refactor.git
cd hass-refactor
npm ci
npm run demo
```

The demo uses committed, sanitized Home Assistant fixtures. It performs real
work:

- 2 entity renames;
- 16 automatic replacements across 8 YAML, Jinja, JSON, Node-RED, and ESPHome
  files;
- 4 report-only references in AppDaemon and `.storage`;
- a copied target, rollback originals, receipt, HTML report, SARIF report, and
  post-apply verification.

Expected final status:

```text
Verification: passed-with-manual-review
```

That status is intentional. AppDaemon source and Home Assistant `.storage`
remain visible in the report and are never silently rewritten.

## Install from a GitHub Release

Download `hass-refactor-0.1.0.tgz` and `checksums.txt` from the latest Release,
verify the SHA-256 checksum, then install the local artifact:

```bash
npm install --global ./hass-refactor-0.1.0.tgz
hass-refactor --version
```

You can also run the checked-out CLI directly:

```bash
node bin/hass-refactor.js --help
```

## Real workflow

### 1. Export and back up

Create a Home Assistant backup first. Extract or copy the configuration into a
normal directory that you can inspect. hass-refactor does not decrypt or restore
Home Assistant backup archives.

Never point this tool at a mounted live configuration if a copied export is
available.

### 2. Declare the exact rename map

```json
{
  "light.lounge_lamp": "light.reading_lamp",
  "sensor.lounge_temperature": "sensor.living_room_temperature"
}
```

The map is deliberately strict:

- IDs must be lowercase `domain.object_id` values;
- source and target domains must match;
- no target may be shared;
- chained and cyclic maps are rejected.

### 3. Scan

```bash
hass-refactor scan ./ha-config --json ./artifacts/scan.json
```

### 4. Build a plan

```bash
hass-refactor plan ./ha-config \
  --map ./renames.json \
  --out ./artifacts/plan.json \
  --html ./artifacts/plan.html \
  --sarif ./artifacts/hass-refactor.sarif
```

Review all blockers and report-only references. A target already present in the
exported entity registry blocks apply.

### 5. Apply to a new directory

```bash
hass-refactor apply ./artifacts/plan.json \
  --source ./ha-config \
  --out ./ha-config-migrated
```

The target must not exist. The source and target cannot contain one another.
Before copying, every changed source file must still match its planned SHA-256.

### 6. Verify

```bash
hass-refactor verify ./artifacts/plan.json \
  --target ./ha-config-migrated \
  --json ./artifacts/verify.json
```

### 7. Complete the Home Assistant-side rename

Use Home Assistant Settings, or its supported entity-registry WebSocket
operation, to rename the actual entity. Review storage-mode dashboards and other
report-only locations in the plan. Integrate the migrated YAML/JSON files using
your normal backup, version-control, validation, and restart process.

**Do not copy a modified `.storage` file into a live installation.**
hass-refactor never modifies it.

## Roll back the migration copy

If the target has not changed since apply:

```bash
hass-refactor rollback \
  ./ha-config-migrated/.hass-refactor/receipt.json \
  --target ./ha-config-migrated
```

Rollback validates both the current post-apply hash and the saved original hash
before restoring any file. If one file drifted, rollback stops before writing.

## Format support

| Input | Scan | Automatic replacement | Notes |
| --- | ---: | ---: | --- |
| `.yaml`, `.yml` | yes | yes | YAML comments excluded; quoted and block-scalar templates included |
| `.json` | yes | yes | Must parse as JSON first |
| Node-RED `flows*.json` | yes | yes | Exact string references only |
| `.jinja`, `.j2`, `.tmpl` | yes | yes | Exact entity-ID tokens |
| ESPHome YAML | yes | yes | Same YAML safety rules |
| `.storage/*` | yes | **no** | Report-only; never edit directly |
| Python/JS/TS/Markdown/text | yes | **no** | Report-only because code can be dynamic |
| `secrets.yaml` | **no** | **no** | Copied unchanged and never scanned |
| binary, symlink, or file over 5 MiB | no | no | Explicitly reported or skipped |

Automatic replacement is lexical, not speculative. It changes only exact
source IDs at pre-recorded byte spans. It does not invent IDs, rewrite YAML
structure, resolve dynamic template expressions, or claim that a Home Assistant
restart will succeed.

## Outputs

- `scan.json`: inventory, locations, adapters, hashes, and parse issues.
- `plan.json`: mappings, collisions, exact replacement spans, manual references,
  and a deterministic plan digest.
- `plan.html`: a static, offline review report.
- `*.sarif`: GitHub code-scanning compatible findings.
- `.hass-refactor/receipt.json`: changed-file hashes and rollback metadata.
- `.hass-refactor/originals/`: originals for changed files only.
- `verify.json`: post-apply hash and stale-reference evidence.

## Acceptance gate

Run the same release gate used by CI:

```bash
npm ci
npm run release:check
```

It enforces:

- JavaScript syntax, JSON validity, newline, whitespace, and metadata checks;
- 19+ behavior tests on Linux-compatible Node APIs;
- minimum 90% line, 85% function, and 80% branch coverage;
- end-to-end demo with source immutability checks;
- credential-pattern, dependency, and co-author-trailer scan;
- two deliberately separated package builds with byte and internal tar metadata
  comparison;
- release package content, SHA-256 manifest, checksums, and gate receipt.

CI repeats the tests on Linux, Windows, and macOS with Node 20, 22, and 24.

## Failure and repair procedure

| Failure | Meaning | Repair |
| --- | --- | --- |
| `invalid-json` | A JSON or `.storage` file cannot be parsed | Restore/export a valid file, then create a fresh scan and plan |
| `registry-target-collision` | The target ID already exists | Choose a different target or resolve the entity in Home Assistant; never force apply |
| `source-not-found` | The export or map may be stale | Confirm the correct config root and source ID |
| `Source drift detected` | A planned file changed after planning | Discard the plan and run `plan` again |
| `Target already exists` | Copy-only guard prevented overwrite | Choose a new empty path; do not delete valuable data just to satisfy the command |
| `target-drift` | A migrated file changed after apply | Review the change, then generate a new plan/copy or restore manually |
| rollback refused | Post-apply bytes no longer match the receipt | Preserve both versions and resolve manually; the tool intentionally avoids overwriting edits |
| `passed-with-manual-review` | Safe replacements passed, but report-only references remain | Review every listed source/`.storage` location in Home Assistant |

For exact commands and recovery examples, see
[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

## Exit codes

| Code | Meaning |
| ---: | --- |
| 0 | Command completed; manual-review warnings may remain |
| 1 | Invalid arguments, malformed input, or I/O failure |
| 2 | Scan/plan blockers |
| 3 | Post-apply verification failure |

## Architecture and trust

The engine is a small set of standard-library modules:

```text
walk -> classify -> parse/scan -> plan -> copy/apply -> receipt -> verify/rollback
```

No network request exists in the runtime. The release package has zero
dependency entries. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for
invariants and [docs/SAFETY.md](docs/SAFETY.md) for the threat model.

## Contributing

Issues and focused pull requests are welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md). Security reports should follow
[SECURITY.md](SECURITY.md), not a public issue.

## License

[MITNC-1.0](LICENSE) © 2026 KanadeK.
