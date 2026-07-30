# hass-refactor v0.1.0

The first public release provides an offline, copy-only entity-reference
refactor workflow for Home Assistant configuration exports.

Highlights:

- scan YAML, JSON, Jinja, Node-RED, ESPHome, AppDaemon, and `.storage`;
- block registry collisions and stale source files;
- apply exact replacements only to a new migration copy;
- preserve originals and emit a SHA-256 receipt;
- verify or safely roll back the copy;
- export static HTML and SARIF;
- install from a deterministic, zero-dependency npm package artifact.

Run the committed proof with:

```bash
npm ci
npm run demo
npm run release:check
```

Read the safety boundary before using a real export. Entity registry and
storage-mode changes must still be completed through Home Assistant-supported
controls.
