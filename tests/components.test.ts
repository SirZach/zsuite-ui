import { describe, expect, test } from "bun:test";

const source = await Bun.file(new URL("../css/components.css", import.meta.url)).text();
// Comments blanked to spaces, so offsets still match the source.
const css = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));

/** The selector of the top-level rule whose block contains offset `at`, or null at the top level. */
function enclosingSelector(at: number): string | null {
  const open: number[] = [];
  for (let i = 0; i < at; i++) {
    if (css[i] === "{") open.push(i);
    else if (css[i] === "}") open.pop();
  }
  const start = open[0];
  if (start === undefined) return null;
  return css.slice(css.lastIndexOf("}", start) + 1, start).trim();
}

const slots = (selector: string) => [...selector.matchAll(/\[data-slot="([\w-]+)"\]/g)].map((m) => m[1]);

describe("the cut in components.css", () => {
  const bevel = [...css.matchAll(/@supports \(corner-shape: bevel\)/g)];
  const fallback = [...css.matchAll(/@supports not \(corner-shape: bevel\)/g)];

  test("has one bevel rule and one fallback, both inside the one cut-part list", () => {
    expect(bevel).toHaveLength(1);
    expect(fallback).toHaveLength(1);
    const list = enclosingSelector(fallback[0]?.index ?? 0);
    expect(list).not.toBeNull();
    expect(enclosingSelector(bevel[0]?.index ?? 0)).toBe(list);
  });

  test("every part that is given a cut size gets the fallback", () => {
    const list = enclosingSelector(fallback[0]?.index ?? 0) ?? "";
    const sized = [...css.matchAll(/([^{}]+)\{\s*--zs-cut: var\(--zs-cut-[a-z]+\);\s*\}/g)].flatMap((m) => slots(m[1] ?? ""));
    expect(sized.length).toBeGreaterThan(15);
    expect(sized.filter((slot) => !slots(list).includes(slot))).toEqual([]);
    expect(list).toContain("[data-cut]");
    expect(slots(list)).toContain("pagination-previous");
    expect(slots(list)).toContain("pagination-next");
  });

  test("cuts by data-cut only, with no class-based cut", () => {
    expect(css).not.toMatch(/\.cut-[a-z]/);
  });
});

describe("alert dialogs in components.css", () => {
  test("every selector that styles a dialog-* slot styles its alert-dialog-* twin", () => {
    const selectors = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1] ?? "");
    const missing = selectors.flatMap((s) =>
      slots(s)
        .filter((slot) => slot?.startsWith("dialog-") && !slots(s).includes(`alert-${slot}`))
        .map((slot) => `${slot} in ${s.trim().slice(0, 60)}`),
    );
    expect(selectors.some((s) => slots(s).includes("alert-dialog-content"))).toBe(true);
    expect(missing).toEqual([]);
  });
});

describe("zsuite parts in components.css", () => {
  test("every zs-* slot is rendered by a React part or documented", async () => {
    const read = (path: string) => Bun.file(new URL(`../${path}`, import.meta.url)).text();
    const react = await Promise.all(
      ["AppShell", "Badge", "Money", "StatTile", "Wordmark"].map((name) => read(`src/react/${name}.tsx`)),
    );
    const docs = await Promise.all(["README.md", "skills/zsuite-theme/references/cut.md"].map(read));
    const used = [...react, ...docs].join("\n");
    const styled = new Set([...css.matchAll(/data-slot="(zs-[\w-]+)"/g)].map((m) => m[1] ?? ""));
    expect([...styled].filter((slot) => !used.includes(`"${slot}"`))).toEqual([]);
  });
});

describe("AppShell in components.css", () => {
  test("sizes the sidebar and rail from overridable variables, 16rem wide by default and 18rem in compact", () => {
    expect(css).toContain("var(--zs-shell-sidebar-width, 16rem)");
    expect(css).toContain("var(--zs-shell-sidebar-width, 18rem)");
    expect(css).toContain("var(--zs-shell-rail-width,");
    expect(css).not.toMatch(/grid-template-columns: 12\.5rem/);
  });

  test("hides the header, footer, switcher and non-item nav content in the rail, desktop widths only", () => {
    const rail = [...css.matchAll(/\[data-collapsed\]/g)].map((m) => m.index ?? 0);
    expect(rail.length).toBeGreaterThan(0);
    const media = css.lastIndexOf("@media (width >= 48rem)", rail[0]);
    expect(media).toBeGreaterThan(-1);
    const block = css.slice(media, css.indexOf("\n}\n", media));
    for (const slot of ["zs-shell-header", "zs-shell-footer", "zs-app-switcher"]) expect(block).toContain(slot);
    expect(block).toContain('[data-slot="zs-shell-nav"] > :not([data-slot="zs-nav-item"], [data-rail])');
    expect(block).toContain("display: none !important");
  });

  test("animates the rail only without reduced motion", () => {
    const at = css.indexOf("transition: grid-template-columns");
    expect(at).toBeGreaterThan(-1);
    expect(css.slice(css.lastIndexOf("@media", at), at)).toStartWith("@media (prefers-reduced-motion: no-preference)");
  });
});

