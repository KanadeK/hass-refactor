# Contributing

## Setup

```bash
git clone https://github.com/KanadeK/hass-refactor.git
cd hass-refactor
npm ci
npm run release:check
```

Node.js 20 or newer is required. Do not add a runtime dependency when a small,
auditable standard-library implementation is practical.

## Change requirements

- Preserve source immutability and copy-only apply.
- Keep `.storage`, secrets, and source code out of automatic replacement.
- Add a failing-path test for every new guard.
- Keep plan output deterministic apart from explicit timestamps and absolute
  display paths.
- Update English and Chinese docs when user-visible commands change.
- Never add real Home Assistant exports, tokens, hostnames, or private entity
  names to fixtures.

## Pull requests

Explain:

1. the user problem;
2. the changed safety boundary;
3. success and failure tests;
4. release-gate output;
5. any format that remains report-only.

Small focused pull requests are preferred.
