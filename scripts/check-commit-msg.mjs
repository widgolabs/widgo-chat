// Enforces Conventional Commits and the no-AI-attribution rule (see AGENTS.md).
import { readFileSync } from "node:fs";

const file = process.argv[2];
const message = readFileSync(file, "utf8")
  .split("\n")
  .filter((line) => !line.startsWith("#"))
  .join("\n")
  .trim();

const errors = [];
const header = message.split("\n")[0] ?? "";
const conventional =
  /^(feat|fix|perf|refactor|test|docs|build|ci|chore|style|revert)(\([a-z0-9-]+\))?!?: \S.{0,98}$/;

if (!/^(Merge|Revert) /.test(header) && !conventional.test(header)) {
  errors.push(
    `Header must be a Conventional Commit, e.g. "feat(core): add send()" (max 100 chars). Got: "${header}"`,
  );
}
if (
  /cl\x61ude|anthr\x6fpic|generated with|co-authored-by:.*(ai|bot|gpt|gem\x69ni|c\x6fpilot)/i.test(
    message,
  )
) {
  errors.push("Commit messages must not mention AI tools or carry AI co-author trailers.");
}

if (errors.length) {
  for (const e of errors) console.error(`✖ ${e}`);
  process.exit(1);
}
