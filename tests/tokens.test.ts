import { describe, expect, test } from "bun:test";
import { buildTokensCss } from "../scripts/build-tokens.ts";
import tokens from "../tokens.json";

const root = new URL("..", import.meta.url);
const read = (path: string) => Bun.file(new URL(path, root)).text();

describe("tokens.css", () => {
  test("is up to date with tokens.json (run bun run build:tokens)", async () => {
    expect(await read("css/tokens.css")).toBe(buildTokensCss(tokens));
  });

  test("with modes.css, defines every --ui-* theme variable @ui-sdk web.css declares on :root", async () => {
    const web = await read("node_modules/@ui-sdk/core/dist/web.css");
    const rootBlock = /:where\(:root, :host\) \{([\s\S]*?)\n {2}\}/.exec(web)?.[1] ?? "";
    // Icons are masks, not theme values: components.css re-points the ones zsuite draws.
    const required = [...rootBlock.matchAll(/(--ui-[a-z-]+):/g)]
      .map((m) => m[1] ?? "")
      .filter((name) => !name.startsWith("--ui-icon-"));
    expect(required.length).toBeGreaterThan(15);

    const css = (await read("css/tokens.css")) + (await read("css/modes.css"));
    expect(required.filter((name) => !css.includes(`${name}:`))).toEqual([]);
  });

  test("theme.css imports modes.css after tokens.css", async () => {
    const theme = await read("css/theme.css");
    expect(theme.indexOf('"./modes.css"')).toBeGreaterThan(theme.indexOf('"./tokens.css"'));
  });
});
