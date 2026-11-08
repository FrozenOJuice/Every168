// Ignore function arguments used for deliberate layout calculations, but still
// inspect literal values beside them (e.g. padding: var(--space-2) 17px).
function outsideFunctions(value) {
  let depth = 0;
  return [...value]
    .map((character) => {
      if (character === "(") depth++;
      if (character === ")") {
        depth--;
        return " ";
      }
      return depth ? " " : character;
    })
    .join("");
}
/** Presentation guard. Layout geometry (widths, offsets, calc and Calendar slots)
 * remains domain-owned; ordinary spacing, type and corners use shared tokens. */
export function checkUiStyles(file, source) {
  if (file.endsWith("/ui-tokens.css")) return [];
  const problems = [];
  // Keep newlines so reports still point to the original source.
  const css = source.replace(/\/\*[\s\S]*?\*\//g, (s) =>
    s.replace(/[^\n]/g, " "),
  );
  const declarations = /([\w-]+)\s*:\s*([^;{}]+);/g;
  for (const match of css.matchAll(declarations)) {
    const [, property, value] = match;
    let reason;
    if (
      /#(?:[\da-f]{3,8})\b|\b(?:rgb|rgba|hsl|hsla)\(/i.test(value) ||
      /\b(?:white|black|red|green|blue|gray|grey|orange|purple|yellow)\b/i.test(
        outsideFunctions(value),
      )
    )
      reason = "Use semantic colour tokens from ui-tokens.css.";
    if (
      (property === "font-size" || property.endsWith("-font-size")) &&
      /\b[\d.]+(?:px|rem)\b/.test(value)
    )
      reason = "Use the shared type scale.";
    if (property === "border-radius" && /\b[\d.]+(?:px|rem)\b/.test(value))
      reason = "Use the shared radius tokens.";
    const spacing =
      /^(?:(?:padding|margin)(?:-(?:block|inline)(?:-start|-end)?|-(?:top|right|bottom|left))?|(?:(?:row|column)-)?gap)$/;
    if (spacing.test(property) && !file.endsWith("/calendar.css")) {
      const lengths = [
        ...outsideFunctions(value).matchAll(/(-?[\d.]+)(px|rem)\b/g),
      ];
      if (lengths.some((m) => m[2] === "rem" || Math.abs(Number(m[1])) <= 48))
        reason =
          "Use shared spacing tokens; reserve literal dimensions for layout geometry.";
    }
    if (reason)
      problems.push(
        `${file}:${css.slice(0, match.index).split("\n").length}: ${property}: ${reason}`,
      );
  }
  return problems;
}
