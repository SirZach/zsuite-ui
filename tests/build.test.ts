// Builds the applied fixture with Vite and Tailwind to prove the documented CSS snippet resolves
// and layers as the README says: ui-sdk first, zsuite inside components, utilities last.
import { beforeAll, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { build } from "vite";
import { stageFixture } from "./stage.ts";

let css = "";
let assets: string[] = [];
let js = "";

beforeAll(async () => {
  const dir = stageFixture("applied-app");
  await build({
    root: dir,
    logLevel: "silent",
    plugins: [tailwindcss()],
    oxc: { jsx: { runtime: "automatic" } },
    build: { outDir: "dist", emptyOutDir: true },
  });
  assets = readdirSync(join(dir, "dist/assets"));
  const cssFile = assets.find((f) => f.endsWith(".css"));
  if (!cssFile) throw new Error("no css emitted");
  css = readFileSync(join(dir, "dist/assets", cssFile), "utf8");
  const jsFile = assets.find((f) => f.startsWith("index-") && f.endsWith(".js"));
  js = jsFile ? readFileSync(join(dir, "dist/assets", jsFile), "utf8") : "";
}, 60_000);

describe("the app CSS snippet", () => {
  test("creates the ui-sdk layer before Tailwind's layers", () => {
    const first = (name: string) => css.indexOf(`@layer ${name}{`);
    const order = ["ui-sdk", "theme", "base", "components", "utilities"].map(first);
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test("puts web.css in components.ui-sdk and zsuite after it inside components", () => {
    const components = css.indexOf("@layer components{");
    const nestedUiSdk = css.indexOf("@layer ui-sdk{", components);
    const tokens = css.indexOf("--ui-primary:#f97316", components);
    const zsuite = css.indexOf("[data-slot=zs-wordmark]", components);
    const utilities = css.indexOf("@layer utilities{");
    expect(nestedUiSdk).toBeGreaterThan(components);
    expect(tokens).toBeGreaterThan(nestedUiSdk);
    expect(zsuite).toBeGreaterThan(nestedUiSdk);
    expect(utilities).toBeGreaterThan(zsuite);
  });

  test("ships the Cut tokens with the orange accent", () => {
    expect(css).toMatch(/--ui-primary:\s*#f97316/);
    expect(css).toContain("--zs-cut-lg");
  });

  test("self-hosts Barlow and Barlow Condensed", () => {
    expect(css).toMatch(/font-family:\s*["']?Barlow Condensed/);
    expect(assets.some((f) => /barlow-condensed-latin-700-normal.*\.woff2$/.test(f))).toBe(true);
    expect(css).not.toContain("fonts.googleapis.com");
  });

  test("generates the bridge utilities the fixture uses", () => {
    expect(css).toMatch(/\.bg-surface\s*\{[^}]*var\(--zs-surface-raised\)/);
    expect(css).toMatch(/\.p-gutter\s*\{[^}]*var\(--zs-gutter\)/);
  });

  test("flattens the nested cut rules for both corner-shape branches", () => {
    expect(css).toMatch(/@supports \(corner-shape:\s*bevel\)\s*\{[^}]*\[data-cut\]/);
    expect(css).toMatch(/@supports not \(corner-shape:\s*bevel\)\s*\{[^}]*\[data-cut\][^{]*\{[^}]*clip-path/);
    expect(css).not.toMatch(/[{};]\s*&/);
  });

  test("bundles the React components from @zsuite/ui/react", () => {
    expect(js).toContain("zs-wordmark");
    expect(js).toContain("zs-app-link");
  });
});
