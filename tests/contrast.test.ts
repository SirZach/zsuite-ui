// WCAG contrast of the documented pairs, in both themes. A background written
// "stripe@surface" composites the translucent hatch stripe over that surface.
import { describe, expect, test } from "bun:test";
import { blend, type Color, wcagContrast } from "culori";
import tokens from "../tokens.json";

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

const byName = new Map(tokens.color.tokens.map((t) => [t.name, t.value]));
const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];

function value(name: string, theme: Theme): string {
  const v = byName.get(name);
  if (!v) throw new Error(`Unknown token ${name}`);
  const raw = typeof v === "string" ? v : v[theme];
  return raw.startsWith("{") ? value(raw.slice(1, -1), theme) : raw;
}

/** A token's color, or "stripe@surface": the translucent stripe composited over the surface. */
function color(spec: string, theme: Theme): Color | string {
  const [top, under] = spec.split("@");
  return under ? blend([color(under, theme), value(top ?? "", theme)]) : value(spec, theme);
}

describe("contrast", () => {
  for (const theme of themes) {
    test.each(PAIRS)(`${theme}: %s on %s is at least %d:1`, (fg, bg, min) => {
      expect(wcagContrast(color(fg, theme), color(bg, theme))).toBeGreaterThanOrEqual(min);
    });
  }

  test("checks a meaningful number of pairs", () => {
    expect(PAIRS.length * themes.length).toBeGreaterThan(100);
  });
});
