import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUiStyles } from "./ui-standards.mjs";
const file = "apps/web/src/styles/example.css";
test("shared tokens and intentional geometry are accepted", () => {
  assert.deepEqual(
    checkUiStyles(
      file,
      `.card { padding: var(--card-padding); gap: var(--form-gap); font-size: var(--text-body); border-radius: var(--radius); color: var(--foreground); width: 350px; padding-bottom: calc(80px + env(safe-area-inset-bottom)); }`,
    ),
    [],
  );
});
test("new one-off spacing, type, corners and literal colours fail", () => {
  assert.equal(
    checkUiStyles(
      file,
      `.card { padding: 17px; gap: 6px; font-size: .85rem; border-radius: 7px; color: #333; background: rgb(1, 2, 3); }`,
    ).length,
    6,
  );
});
test("multiline declarations are checked and comments are ignored", () => {
  const result = checkUiStyles(
    file,
    `/* padding: 17px; */\n.card {\n  padding:\n    6px 2px;\n}`,
  );
  assert.equal(result.length, 1);
  assert.match(result[0], /example.css:3:/);
});
test("Calendar geometry is exempt from spacing only", () => {
  const result = checkUiStyles(
    "apps/web/src/styles/calendar.css",
    `.slot { padding: 1px 3px; font-size: .85rem; color: #333; }`,
  );
  assert.equal(result.length, 2);
});
test("token definitions are the only source of raw presentation values", () => {
  assert.deepEqual(
    checkUiStyles(
      "apps/web/src/styles/ui-tokens.css",
      ":root { --primary: #196b57; --space-4: 16px; }",
    ),
    [],
  );
});

test("mixed token/literal values, rem spacing and named colours cannot bypass the check", () => {
  assert.equal(
    checkUiStyles(
      file,
      `.card { padding: var(--space-2) 17px; margin: 1rem; color: red; --local-font-size: .85rem; }`,
    ).length,
    4,
  );
});
