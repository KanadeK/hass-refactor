function location(path, line = 1, column = 1) {
  return {
    physicalLocation: {
      artifactLocation: { uri: path ?? "hass-refactor://plan" },
      region: { startLine: line, startColumn: column }
    }
  };
}

export function planToSarif(plan) {
  const results = [];
  for (const blocker of plan.blockers) {
    results.push({
      ruleId: "HR003",
      level: "error",
      message: { text: blocker.message },
      locations: [location(blocker.path)]
    });
  }
  for (const reference of plan.manualReferences) {
    results.push({
      ruleId: "HR002",
      level: "warning",
      message: {
        text: `Manual Home Assistant reference requires review: ${reference.source} -> ${reference.target}`
      },
      locations: [location(reference.path, reference.line, reference.column)]
    });
  }
  for (const operation of plan.operations) {
    for (const replacement of operation.replacements) {
      results.push({
        ruleId: "HR001",
        level: "note",
        message: {
          text: `Planned entity reference replacement: ${replacement.source} -> ${replacement.target}`
        },
        locations: [
          location(operation.path, replacement.line, replacement.column)
        ]
      });
    }
  }

  return {
    $schema:
      "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "hass-refactor",
            version: "0.1.0",
            informationUri: "https://github.com/KanadeK/hass-refactor",
            rules: [
              {
                id: "HR001",
                name: "PlannedReplacement",
                shortDescription: { text: "Reference can be replaced in a migration copy." }
              },
              {
                id: "HR002",
                name: "ManualReference",
                shortDescription: { text: "Reference requires source or Home Assistant review." }
              },
              {
                id: "HR003",
                name: "BlockingConflict",
                shortDescription: { text: "Plan contains a blocking conflict." }
              }
            ]
          }
        },
        automationDetails: { id: `hass-refactor/${plan.planDigest}` },
        results
      }
    ]
  };
}
