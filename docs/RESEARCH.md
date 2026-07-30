# Opportunity research

Research date: **2026-07-30**.

## Selection criteria

The project had to:

1. avoid the owner's existing projects and previously discussed concepts;
2. solve a current, repeatedly described problem;
3. have a large reachable open-source community;
4. have a narrow competitive gap that can be delivered as real software;
5. support deterministic local acceptance without paid services or private
   data.

## Existing-project exclusion

The local and remote inventory already covered AI-agent security, AGENTS.md
tools, repository onboarding, API testing, data privacy scans, spreadsheet and
PDF preflight, game simulations, PC wiring, environmental sensors, laundry
planning, subtitle gates, release tooling, and other local-first workbenches.

Home Assistant entity-reference migration was not represented.

## Candidate matrix

| Candidate | Demand evidence | Competitive density | Decision |
| --- | --- | --- | --- |
| Cross-platform filename portability audit | Current macOS/Windows Unicode and cloud-sync complaints | Recent `git-path-audit`, NameCheck, CrossRename, and ZIP-specific tools already cover much of the space | Reject |
| Scientific figure submission/accessibility preflight | Researchers repeatedly ask about DPI, font consistency, and color blindness | Several 2026 figure checkers and plotting libraries launched recently | Reject |
| Home Assistant entity-reference refactor | Repeated reports that entity renames break automations and dashboards; renewed 2026 naming concern | One broad live Entity Manager add-on found, but no result combining offline export analysis, immutable source, hash-bound spans, migration copy, receipt, rollback, HTML, and SARIF | Select |

## Demand and reach

- [Home Assistant Analytics](https://analytics.home-assistant.io/) reported
  more than 650,000 opt-in active installations during research.
- A highly discussed
  [Home Assistant entity-naming thread](https://www.reddit.com/r/homeassistant/comments/1dq6tiw/)
  explicitly compared the missing behavior to IDE rename refactoring.
- 2026 threads again warned that entity changes can require manual updates to
  automations and dashboards.
- Home Assistant's official
  [configuration splitting documentation](https://www.home-assistant.io/docs/configuration/splitting_configuration)
  shows that references can be spread across nested YAML includes and template
  blocks.
- Home Assistant's official
  [backup integration](https://www.home-assistant.io/integrations/backup/)
  makes backup-first guidance practical across installation types.

## Competitor boundary

The closest result was
[Skjall/home-assistant-entity-manager](https://github.com/Skjall/home-assistant-entity-manager),
a live Home Assistant add-on for naming conventions, batch entity management,
dependency updates, and device swaps.

hass-refactor does not claim that entity dependency tracking is unprecedented.
Its bounded gap is the complete safety combination:

- offline exported directory;
- no Home Assistant credentials;
- exact replacement spans tied to source hashes;
- nonexistent copy target;
- `.storage` and source-code report-only policy;
- portable JSON/HTML/SARIF plan;
- originals, receipt, verification, and guarded rollback;
- zero runtime dependencies.

Repository and code searches for combinations such as “Home Assistant
transactional entity rename rollback refactor” did not return an implementation
with that boundary on the research date. Search absence is evidence of a gap,
not proof that no private or unindexed implementation exists.

## Why it may earn attention

- The pain is easy to recognize in one sentence.
- The demo proves behavior without requiring a Home Assistant instance.
- The tool is useful before a risky action, where evidence and rollback matter.
- Home Assistant, Node-RED, ESPHome, and AppDaemon form adjacent contributor
  communities.
- Static HTML and SARIF make results shareable in issues and CI.

Stars and traffic cannot be guaranteed. They still require distribution,
feedback, maintenance, and earned trust after release.
