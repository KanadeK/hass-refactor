function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function statusLabel(status) {
  return status.replaceAll("-", " ");
}

function rows(values, render) {
  if (values.length === 0) {
    return '<tr><td colspan="6" class="empty">None</td></tr>';
  }
  return values.map(render).join("\n");
}

export function renderPlanHtml(plan) {
  const mappingRows = rows(plan.analyses, (analysis) => `
    <tr>
      <td><code>${escapeHtml(analysis.source)}</code></td>
      <td><code>${escapeHtml(analysis.target)}</code></td>
      <td>${analysis.sourceRegistered ? "yes" : "no"}</td>
      <td>${analysis.automaticReferences}</td>
      <td>${analysis.manualReferences}</td>
      <td>${analysis.targetRegistered ? "collision" : "clear"}</td>
    </tr>`);
  const operationRows = rows(plan.operations, (operation) => `
    <tr>
      <td><code>${escapeHtml(operation.path)}</code></td>
      <td>${escapeHtml(operation.kind)}</td>
      <td>${operation.replacements.length}</td>
      <td colspan="3"><code>${escapeHtml(operation.beforeSha256.slice(0, 16))}…</code></td>
    </tr>`);
  const manualRows = rows(plan.manualReferences, (reference) => `
    <tr>
      <td><code>${escapeHtml(reference.path)}</code></td>
      <td>${reference.line}:${reference.column}</td>
      <td><code>${escapeHtml(reference.source)}</code></td>
      <td>${escapeHtml(reference.kind)}</td>
      <td colspan="2">${escapeHtml(reference.context)}</td>
    </tr>`);
  const issueRows = rows(
    [...plan.blockers, ...plan.warnings],
    (issue) => `
    <tr>
      <td><span class="severity ${escapeHtml(issue.severity)}">${escapeHtml(issue.severity)}</span></td>
      <td><code>${escapeHtml(issue.code)}</code></td>
      <td colspan="2"><code>${escapeHtml(issue.path ?? "global")}</code></td>
      <td colspan="2">${escapeHtml(issue.message)}</td>
    </tr>`
  );

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>hass-refactor plan ${escapeHtml(plan.planDigest.slice(0, 12))}</title>
  <style>
    :root { color-scheme: light; --ink:#13231d; --muted:#607069; --paper:#f6f2e8; --card:#fffdf7; --line:#d8d3c5; --green:#006b4f; --amber:#9a5a00; --red:#a12d2d; }
    * { box-sizing:border-box; }
    body { margin:0; background:var(--paper); color:var(--ink); font:15px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif; }
    main { width:min(1120px,calc(100% - 32px)); margin:32px auto 64px; }
    header { display:grid; grid-template-columns:1fr auto; gap:20px; align-items:end; border-bottom:3px solid var(--ink); padding-bottom:20px; }
    h1 { margin:0; font-size:clamp(32px,6vw,64px); letter-spacing:-.055em; line-height:.95; }
    h2 { margin:36px 0 12px; font-size:20px; }
    p { margin:8px 0; }
    code { font:13px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace; overflow-wrap:anywhere; }
    .status { padding:8px 12px; border:1px solid currentColor; border-radius:999px; color:var(--green); text-transform:uppercase; font-weight:800; letter-spacing:.08em; }
    .status.blocked { color:var(--red); }
    .digest { color:var(--muted); }
    .metrics { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:12px; margin:24px 0; }
    .metric { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px; }
    .metric strong { display:block; font-size:28px; }
    .metric span { color:var(--muted); }
    .table-wrap { overflow:auto; background:var(--card); border:1px solid var(--line); border-radius:12px; }
    table { width:100%; border-collapse:collapse; min-width:720px; }
    th,td { padding:11px 12px; border-bottom:1px solid var(--line); text-align:left; vertical-align:top; }
    th { color:var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.08em; }
    tr:last-child td { border-bottom:0; }
    .empty { color:var(--muted); text-align:center; }
    .severity { font-weight:800; text-transform:uppercase; }
    .severity.error { color:var(--red); }
    .severity.warning { color:var(--amber); }
    .safety { border-left:5px solid var(--green); padding:12px 16px; background:var(--card); }
    ol { margin:8px 0 0; padding-left:20px; }
    footer { margin-top:44px; color:var(--muted); border-top:1px solid var(--line); padding-top:16px; }
  </style>
</head>
<body>
<main>
  <header>
    <div>
      <h1>hass-refactor</h1>
      <p class="digest">Plan <code>${escapeHtml(plan.planDigest)}</code></p>
    </div>
    <span class="status ${escapeHtml(plan.status)}">${escapeHtml(statusLabel(plan.status))}</span>
  </header>

  <section class="metrics">
    <div class="metric"><strong>${plan.summary.mappings}</strong><span>entity renames</span></div>
    <div class="metric"><strong>${plan.summary.changedFiles}</strong><span>copy-safe files</span></div>
    <div class="metric"><strong>${plan.summary.automaticReplacements}</strong><span>automatic replacements</span></div>
    <div class="metric"><strong>${plan.summary.manualReferences}</strong><span>manual references</span></div>
    <div class="metric"><strong>${plan.summary.blockers}</strong><span>blockers</span></div>
  </section>

  <section class="safety">
    <strong>Safe execution order</strong>
    <ol>
      <li>Create and verify a Home Assistant backup.</li>
      <li>Resolve every blocker and review report-only references.</li>
      <li>Apply this plan to a new directory, never directly to a live config.</li>
      <li>Verify the receipt, then rename entities through Home Assistant itself.</li>
    </ol>
  </section>

  <h2>Rename matrix</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Source</th><th>Target</th><th>Registered</th><th>Automatic</th><th>Manual</th><th>Target</th></tr></thead>
    <tbody>${mappingRows}</tbody>
  </table></div>

  <h2>Automatic file operations</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Path</th><th>Kind</th><th>Replacements</th><th colspan="3">Before SHA-256</th></tr></thead>
    <tbody>${operationRows}</tbody>
  </table></div>

  <h2>Report-only references</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Path</th><th>Location</th><th>Entity</th><th>Kind</th><th colspan="2">Context</th></tr></thead>
    <tbody>${manualRows}</tbody>
  </table></div>

  <h2>Blockers and warnings</h2>
  <div class="table-wrap"><table>
    <thead><tr><th>Severity</th><th>Code</th><th colspan="2">Path</th><th colspan="2">Message</th></tr></thead>
    <tbody>${issueRows}</tbody>
  </table></div>

  <footer>Generated locally. No configuration data was uploaded.</footer>
</main>
</body>
</html>
`;
}
