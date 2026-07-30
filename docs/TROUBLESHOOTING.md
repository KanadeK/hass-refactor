# Troubleshooting and repair

All repair paths preserve the original export. Do not remove or overwrite a
directory merely to make a command succeed.

## `invalid-json`

The named JSON or `.storage` file did not parse.

1. Open the file named in `scan.json` or `plan.html`.
2. Confirm the export completed and the file was not truncated.
3. Restore it from a known-good Home Assistant backup or re-export.
4. Run `scan` and `plan` again.

Never bypass this blocker with a text replacement.

## `registry-target-collision`

The target entity ID already exists in `.storage/core.entity_registry`.

1. Inspect both entities in Home Assistant Settings.
2. Pick a unique target or deliberately resolve the existing entity.
3. Update `renames.json`.
4. Generate a new plan.

Deleting the registry entry by hand is not a supported repair.

## `source-not-in-registry`

The ID may belong to a YAML-only entity, the wrong installation, or an
incomplete export.

1. Search Home Assistant's entity list.
2. Confirm the export's `.storage/core.entity_registry` matches that
   installation.
3. Confirm the exact domain and object ID.
4. Continue only when the absence is understood.

## `source-not-found`

Confirm the configuration root, include directories, and spelling. The scanner
does not inspect binary files, symlinks, files above 5 MiB, or `secrets.yaml`.

## `Source drift detected`

One or more automatic files changed after the plan was created.

1. Preserve the old plan for audit.
2. Review the new changes.
3. Run `plan` again against the current export.
4. Review the new digest and diff before `apply`.

There is no force flag.

## `Target already exists`

The copy-only guard prevented an overwrite. Choose a new path:

```bash
hass-refactor apply plan.json --source ha-config --out ha-config-migrated-2
```

If the old target is disposable, archive or remove it yourself only after
confirming its absolute path and contents. hass-refactor does not delete it.

## `passed-with-manual-review`

Automatic files and hashes passed, but one or more references remain in
report-only formats.

Typical actions:

- rename the entity in Home Assistant Settings;
- update a storage-mode dashboard in the dashboard editor;
- update AppDaemon, pyscript, or custom integration source;
- inspect Node-RED function code that assembles IDs dynamically;
- run the configuration check and restart/reload appropriate components.

Re-run `scan` on a fresh export after the Home Assistant-side work if you need a
closure record.

## `target-drift`

A file in the migration copy no longer matches the receipt.

1. Preserve the target and receipt.
2. Diff the changed file against `.hass-refactor/originals/<path>`.
3. Either keep and manually validate the edit, or create a fresh migration copy.
4. Do not run rollback expecting it to overwrite the newer edit; rollback will
   refuse it.

## Rollback refused

Rollback validates all files before restoring the first. A refusal means either
the target or saved original differs from the receipt.

Copy the target, receipt, and originals to a separate recovery location, then
resolve with a three-way diff:

1. source export;
2. saved original;
3. current migrated file.

## CI coverage threshold failed

Run:

```bash
npm test
```

The final table lists uncovered lines. Add a behavioral test for the missed
success or failure path. Do not lower thresholds to publish.

## Package determinism failed

Run:

```bash
npm run package:determinism
```

Check that generated, timestamped, or release files are not included by the
`files` list in `package.json`. The checker compares both archive bytes and tar
entry metadata across builds separated by more than one second.
