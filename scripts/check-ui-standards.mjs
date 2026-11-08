import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkUiStyles } from "./ui-standards.mjs";
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}
const problems = walk("apps/web/src")
  .filter((file) => file.endsWith(".css"))
  .flatMap((file) => checkUiStyles(file, readFileSync(file, "utf8")));
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(
  "Shared UI spacing, typography, radius and colour conventions passed.",
);
