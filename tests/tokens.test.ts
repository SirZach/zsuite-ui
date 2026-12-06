import { describe, expect, test } from "bun:test";
import tokens from "../tokens.json";
import { buildTokensCss, type Tokens } from "../scripts/build-tokens.ts";

const root = new URL("..", import.meta.url);
const read = (path: string) => Bun.file(new URL(path, root)).text();

describe("tokens.css", () => {
  test("is up to date with tokens.json (run bun run build:tokens)", async () => {
    expect(await read("css/tokens.css")).toBe(buildTokensCss(tokens as Tokens));
  });

  test("defines every --ui-* theme variable @ui-sdk web.css declares on :root", async () => {
    const web = await read("node_modules/@ui-sdk/core/dist/web.css");
    const rootBlock = /:where\(:root, :host\) \{([\s\S]*?)\n {2}\}/.exec(web)?.[1] ?? "";
    // Icons are masks, not theme values: components.css re-points the ones zsuite draws.
    const required = [...rootBlock.matchAll(/(--ui-[a-z-]+):/g)]
      .map((m) => m[1])
      .filter((name) => !name.startsWith("--ui-icon-"));
    expect(required.length).toBeGreaterThan(15);

    const css = await read("css/tokens.css");
    const missing = required.filter((name) => !css.includes(`${name}:`));
    expect(missing).toEqual([]);
  });

  test("themed colors use light-dark() and follow data-color-scheme", async () => {
    const css = await read("css/tokens.css");
    expect(css).toContain("--zs-canvas: light-dark(#eef1f5, #020817);");
    expect(css).toContain("--ui-primary: #f97316;");
    expect(css).toContain('[data-color-scheme="dark"] {\n  color-scheme: dark;');
    expect(css).toMatch(/--ui-shadow: 0 1px 2px light-dark\(rgba\(2, 8, 23, 0\.06\), rgba\(0, 0, 0, 0\.5\)\)/);
  });

  test("each density sets spacing, font size and the cut sizes", async () => {
    const css = await read("css/tokens.css");
    const compact = /\[data-density="compact"\] \{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
    for (const name of ["--ui-spacing", "--ui-font-size", "--zs-row-height", "--zs-cut-control", "--zs-cut-container", "--zs-cut-chip"]) {
      expect(compact).toContain(`${name}:`);
    }
    expect(compact).toContain("--ui-spacing: var(--zs-spacing-compact);");
    expect(css).toContain(':root,\n[data-density="comfortable"] {\n  --ui-spacing: var(--zs-spacing-comfortable);');
  });

  test("a shadow whose structure differs by theme is refused", () => {
    const broken = structuredClone(tokens) as Tokens;
    broken.shadow.tokens[0].value = { light: "0 1px 2px #000", dark: "0 2px 4px #fff, 0 0 1px #000" };
    expect(() => buildTokensCss(broken)).toThrow("only colors may differ");
  });
});
