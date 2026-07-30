import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { projectFiles } from "./project-files.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = await projectFiles(root);
const findings = [];
const patterns = [
  ["github-classic-token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g],
  ["github-fine-grained-token", /\bgithub_pat_[A-Za-z0-9_]{40,}\b/g],
  ["aws-access-key", /\bAKIA[0-9A-Z]{16}\b/g],
  ["private-key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ["slack-token", /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/g]
];

for (const filePath of files) {
  const relative = path.relative(root, filePath).split(path.sep).join("/");
  const buffer = await readFile(filePath);
  if (buffer.includes(0)) {
    continue;
  }
  const text = buffer.toString("utf8");
  for (const [rule, expression] of patterns) {
    expression.lastIndex = 0;
    if (expression.test(text)) {
      findings.push(`${relative}: ${rule}`);
    }
  }
  const coAuthorTrailer = new RegExp(`Co-${"authored"}-by:`, "i");
  if (coAuthorTrailer.test(text)) {
    findings.push(`${relative}: co-author-trailer`);
  }
}

const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
const dependencyEntries = Object.keys(lock.packages).filter((key) => key !== "");
if (dependencyEntries.length > 0) {
  findings.push(`package-lock.json: expected zero dependencies, found ${dependencyEntries.length}`);
}

if (findings.length > 0) {
  process.stderr.write(`${findings.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `Security scan passed: ${files.length} files, zero dependency entries, no credential patterns or co-author trailers.\n`
  );
}
