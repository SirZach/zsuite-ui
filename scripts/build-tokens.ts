// Generates css/tokens.css from tokens.json. Run with `bun run build:tokens`.
// tests/tokens.test.ts fails when the committed tokens.css is stale.

type ThemedValue = string | Record<string, string>;
type Token = { name: string; value: ThemedValue; usage?: string };
type TypeStyle = {
  name: string;
  fontSize: string;
  lineHeight: string;
  fontWeight: number;
  letterSpacing?: string;
};
export type Tokens = {
  color: { themes: { id: string }[]; tokens: Token[] };
  type: {
    families: Record<string, string>;
    groups: { family: string; styles: TypeStyle[] }[];
  };
  spacing: { tokens: Token[] };
  radius: { tokens: Token[] };
  shape: { tokens: Token[] };
  shadow: { tokens: Token[] };
  density: { tokens: Token[] };
};

// Which token each density feeds into the variables components read.
const DENSITY: Record<"comfortable" | "compact", Record<string, string>> = {
  comfortable: {
    "ui-spacing": "zs-spacing-comfortable",
    "ui-font-size": "zs-font-size-comfortable",
    "zs-row-height": "zs-row-comfortable",
    "zs-cut-chip": "zs-cut-sm",
    "zs-cut-control": "zs-cut-md",
    "zs-cut-container": "zs-cut-lg",
    "zs-gutter": "zs-space-6",
  },
  compact: {
    "ui-spacing": "zs-spacing-compact",
    "ui-font-size": "zs-font-size-compact",
    "zs-row-height": "zs-row-compact",
    "zs-cut-chip": "zs-cut-xs",
    "zs-cut-control": "zs-cut-sm",
    "zs-cut-container": "zs-cut-md",
    "zs-gutter": "zs-space-3",
  },
};

const STAT_SIZE = { comfortable: "2.5rem", compact: "1.75rem" };

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/g;

/** "{zs-surface-raised}" becomes var(--zs-surface-raised); anything else is kept. */
function ref(value: string): string {
  const m = /^\{([A-Za-z0-9_.-]+)\}$/.exec(value.trim());
  return m ? `var(--${m[1]})` : value;
}

/** light-dark() takes colors only, so a themed shadow pairs its colors one by one. */
function lightDark(light: string, dark: string): string {
  if (light === dark) return ref(light);
  const lightColors = light.match(COLOR_RE) ?? [];
  const darkColors = dark.match(COLOR_RE) ?? [];
  const isSingleColor = lightColors.length === 1 && lightColors[0] === light.trim();
  if (isSingleColor) return `light-dark(${ref(light)}, ${ref(dark)})`;
  if (
    lightColors.length !== darkColors.length ||
    light.replace(COLOR_RE, "#") !== dark.replace(COLOR_RE, "#")
  ) {
    throw new Error(`Cannot pair "${light}" with "${dark}": only colors may differ by theme`);
  }
  let i = 0;
  return light.replace(COLOR_RE, () => {
    const pair = `light-dark(${lightColors[i]}, ${darkColors[i]})`;
    i++;
    return pair;
  });
}

function themed(token: Token, themes: string[]): string {
  const { value } = token;
  if (typeof value === "string") return ref(value);
  const light = value[themes[0]];
  const dark = value[themes[1]] ?? light;
  return lightDark(light, dark);
}

function block(selector: string, decls: [string, string][]): string {
  const body = decls.map(([k, v]) => `  --${k}: ${v};`).join("\n");
  return `${selector} {\n${body}\n}\n`;
}

export function buildTokensCss(tokens: Tokens): string {
  const themes = tokens.color.themes.map((t) => t.id);
  const out: string[] = [
    "/* @zsuite/ui tokens. Generated from tokens.json by scripts/build-tokens.ts: do not edit. */\n",
    `/* Color scheme follows @ui-sdk createColorScheme: data-color-scheme="system" | "light" | "dark". */
:root,
[data-color-scheme="system"] {
  color-scheme: light dark;
}

[data-color-scheme="light"] {
  color-scheme: light;
}

[data-color-scheme="dark"] {
  color-scheme: dark;
}
`,
  ];

  // Colors and shadows are declared on every element with its own scheme, so
  // light-dark() resolves against that element when a build polyfills it.
  const colorDecls: [string, string][] = [
    ...tokens.color.tokens.map((t): [string, string] => [t.name, themed(t, themes)]),
    ...tokens.shadow.tokens.map((t): [string, string] => [t.name, themed(t, themes)]),
  ];
  out.push(block(":root,\n[data-color-scheme]", colorDecls));

  const families = Object.entries(tokens.type.families).map(([k, v]): [string, string] => [
    `zs-font-${k}`,
    v,
  ]);
  const scalar = [
    ...tokens.spacing.tokens,
    ...tokens.radius.tokens,
    ...tokens.shape.tokens,
    ...tokens.density.tokens,
  ].map((t): [string, string] => [t.name, themed(t, themes)]);
  out.push(
    block(":root", [
      ...scalar,
      ...families,
      ["ui-font-sans", "var(--zs-font-sans)"],
      ["ui-font-mono", "var(--zs-font-mono)"],
    ]),
  );

  for (const density of ["comfortable", "compact"] as const) {
    const selector =
      density === "comfortable" ? ':root,\n[data-density="comfortable"]' : '[data-density="compact"]';
    const decls = Object.entries(DENSITY[density]).map(([k, v]): [string, string] => [
      k,
      `var(--${v})`,
    ]);
    decls.push(["zs-stat-size", STAT_SIZE[density]]);
    out.push(block(selector, decls));
  }

  out.push("/* Text styles. Display styles are uppercased by CSS: write the words in sentence case. */");
  for (const group of tokens.type.groups) {
    for (const s of group.styles) {
      const decls = [
        `font-family: var(--zs-font-${group.family})`,
        `font-size: ${s.fontSize}`,
        `line-height: ${s.lineHeight}`,
        `font-weight: ${s.fontWeight}`,
      ];
      if (s.letterSpacing) decls.push(`letter-spacing: ${s.letterSpacing}`);
      if (group.family === "display") decls.push("text-transform: uppercase");
      out.push(`.zs-${s.name} {\n${decls.map((d) => `  ${d};`).join("\n")}\n}`);
    }
  }

  return `${out.join("\n")}\n`;
}

if (import.meta.main) {
  const root = new URL("..", import.meta.url);
  const tokens = (await Bun.file(new URL("tokens.json", root)).json()) as Tokens;
  await Bun.write(new URL("css/tokens.css", root), buildTokensCss(tokens));
  console.log("Wrote css/tokens.css");
}
