# Safety model

## Protected assets

- the original Home Assistant configuration export;
- secrets copied within that export;
- entity registry integrity;
- manual edits made after migration;
- evidence needed to understand and reverse automatic changes.

## Threats and controls

| Threat | Control |
| --- | --- |
| Stale plan overwrites a newer file | Per-file SHA-256 verification before copy |
| Wrong directory is overwritten | Target must not exist; no in-place mode |
| Path traversal in a tampered plan | Every plan and receipt path is resolved inside the selected root |
| Symlink writes escape the tree | Symlinks are skipped and reported |
| YAML serializer destroys comments/anchors | No YAML reserialization; exact spans only |
| Invalid JSON is modified | JSON parse failure is a blocker |
| Secrets leak into reports | `secrets.yaml` is never scanned |
| Internal Home Assistant state is corrupted | `.storage` is report-only |
| Rollback destroys later edits | Current after-hash must match the receipt |
| Package dependency compromise | v0.1.0 has zero dependency entries |

## Operator responsibilities

1. Create a Home Assistant backup and confirm it is restorable.
2. Work from an exported/copy directory.
3. Review blockers and every report-only reference.
4. Rename the live entity using Home Assistant-supported controls.
5. Validate configuration through the Home Assistant installation type's normal
   check process.
6. Preserve the plan, receipt, verify report, and original backup until the
   installation is stable.

## Security non-claims

hass-refactor is not a sandbox, secret scanner, Home Assistant validator, or
proof that a migrated installation is safe to operate. A successful verify
means only that the planned file-level transformation and receipt hashes match.
