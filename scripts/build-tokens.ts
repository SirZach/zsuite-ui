// Generates css/tokens.css from tokens.json. Run with `bun run build:tokens`.
// tests/tokens.test.ts fails when the committed tokens.css is stale. The color scheme and density
// rules do not come from tokens.json: they are hand-written in css/modes.css.
import tokensJson from "../tokens.json";

export type Tokens = typeof tokensJson;
type Value = Tokens["color"]["tokens"][number]["value"];

/** "{zs-shadow-near}" becomes var(--zs-shadow-near), wherever it appears in the value. */
const ref = (value: string) => value.replace(/\{([\w.-]+)\}/g, "var(--$1)");

const resolve = (value: Value) =>
  typeof value === "string" || value.light === value.dark
    ? ref(typeof value === "string" ? value : value.light)
    : `light-dark(${ref(value.light)}, ${ref(value.dark)})`;

function block(selector: string, decls: [string, string][]): string {
  return `${selector} {\n${decls.map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}\n`;
}

export function buildTokensCss(tokens: Tokens): string {
  const decls = (list: { name: string; value: Value }[]) =>
    list.map((t): [string, string] => [t.name, resolve(t.value)]);
  const families = Object.entries(tokens.type.families).map(([k, v]): [string, string] => [`zs-font-${k}`, v]);
  return [
    "/* @zsuite/ui tokens. Generated from tokens.json by scripts/build-tokens.ts: do not edit. */\n",
    // Colors (and the shadow built from them) sit on every element with its own scheme, so
    // light-dark() resolves against that element when a build polyfills it.
    block(":root,\n[data-color-scheme]", decls([...tokens.color.tokens, ...tokens.shadow.tokens])),
    block(":root", [
      ...decls([...tokens.spacing.tokens, ...tokens.radius.tokens, ...tokens.shape.tokens, ...tokens.density.tokens]),
      ...families,
      ["ui-font-sans", "var(--zs-font-sans)"],
      ["ui-font-mono", "var(--zs-font-mono)"],
    ]),
  ].join("\n");
}

if (import.meta.main) {
  await Bun.write(new URL("../css/tokens.css", import.meta.url), buildTokensCss(tokensJson));
  console.log("Wrote css/tokens.css");
}
