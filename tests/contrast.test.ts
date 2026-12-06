// WCAG contrast of the documented pairs, in both themes. A background written
// "stripe@surface" composites the translucent hatch stripe over that surface.
import { describe, expect, test } from "bun:test";
import tokens from "../tokens.json";

type Rgba = [number, number, number, number];
type Pair = [fg: string, bg: string, min: number];

const TEXT = 4.5;
const EDGE = 3;

const surfaces = ["zs-canvas", "zs-surface-raised", "ui-background"];
const onSurfaces = (fg: string, extra: string[] = [], min = TEXT): Pair[] =>
  [...surfaces, ...extra].map((bg): Pair => [fg, bg, min]);
const onHatch = (fg: string, stripe: string): Pair[] =>
  ["zs-surface-raised", "zs-accent-soft", "zs-canvas"].map((bg): Pair => [fg, `${stripe}@${bg}`, TEXT]);

const PAIRS: Pair[] = [
  ...onSurfaces("ui-foreground", ["ui-muted", "zs-accent-soft"]),
  ...onSurfaces("ui-muted-foreground", ["ui-muted", "zs-accent-soft"]),
  ["ui-background", "ui-foreground", TEXT],
  ["ui-primary-foreground", "ui-primary", TEXT],
  ...onSurfaces("zs-accent-text", ["ui-muted"]),
  ["zs-accent-soft-foreground", "zs-accent-soft", TEXT],
  ...onSurfaces("ui-destructive", ["ui-muted", "zs-accent-soft"]),
  ["zs-danger-solid-foreground", "zs-danger-solid", TEXT],
  ["zs-danger-soft-foreground", "zs-danger-soft", TEXT],
  ...onSurfaces("zs-success", ["ui-muted"]),
  ["zs-success-soft-foreground", "zs-success-soft", TEXT],
  ["zs-warning-foreground", "zs-warning", TEXT],
  ...onSurfaces("zs-warning-text"),
  ["zs-warning-soft-foreground", "zs-warning-soft", TEXT],
  ...onSurfaces("zs-info"),
  ["zs-info-soft-foreground", "zs-info-soft", TEXT],
  ...onHatch("ui-foreground", "zs-hatch"),
  ...onHatch("ui-muted-foreground", "zs-hatch"),
  ...onHatch("ui-foreground", "zs-hatch-danger"),
  ...onHatch("ui-destructive", "zs-hatch-danger"),
  ...onSurfaces("ui-input", [], EDGE),
  ...onSurfaces("ui-ring", ["ui-muted", "zs-accent-soft"], EDGE),
  ...onSurfaces("ui-ring-border", [], EDGE),
  ...onSurfaces("zs-primary-border", [], EDGE),
  // Focus rings drawn inside orange and danger fills in the cut fallback.
  ["ui-primary-foreground", "ui-primary", EDGE],
  ["zs-danger-solid-foreground", "zs-danger-solid", EDGE],
  // Warning must read lighter than the orange accent, not just a different hue.
  ["zs-warning", "ui-primary", 1.5],
];

const byName = new Map(tokens.color.tokens.map((t) => [t.name, t]));
const themes = tokens.color.themes.map((t) => t.id);

function value(name: string, theme: string): string {
  const token = byName.get(name);
  if (!token) throw new Error(`Unknown token ${name}`);
  const v =
    typeof token.value === "string"
      ? token.value
      : ((token.value as Record<string, string>)[theme] ?? (token.value as Record<string, string>)[themes[0]]);
  return v.startsWith("{") ? value(v.slice(1, -1), theme) : v;
}

function parse(v: string): Rgba {
  if (v.startsWith("#")) {
    let h = v.slice(1);
    if (h.length === 3) h = [...h].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16)).concat(1) as Rgba;
  }
  const m = /rgba?\(([^)]+)\)/.exec(v);
  if (!m) throw new Error(`Cannot parse ${v}`);
  const [r, g, b, a = 1] = m[1].split(",").map((s) => Number.parseFloat(s));
  return [r, g, b, a];
}

const over = (top: Rgba, under: Rgba): Rgba =>
  [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Rgba;

function color(spec: string, theme: string): Rgba {
  if (spec.includes("@")) {
    const [stripe, surface] = spec.split("@");
    return over(parse(value(stripe, theme)), color(surface, theme));
  }
  return parse(value(spec, theme));
}

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgba) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

export function contrast(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("contrast", () => {
  for (const theme of themes) {
    test.each(PAIRS)(`${theme}: %s on %s is at least %d:1`, (fg, bg, min) => {
      const ratio = contrast(color(fg, theme), color(bg, theme));
      expect(ratio).toBeGreaterThanOrEqual(min);
    });
  }

  test("checks a meaningful number of pairs", () => {
    expect(PAIRS.length * themes.length).toBeGreaterThan(100);
  });
});
