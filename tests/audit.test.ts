import { beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type AuditResult, audit } from "../bin/zsuite-ui.ts";
import manifest from "../manifest.json";
import pkg from "../package.json";
import { repoRoot, stageFixture } from "./stage.ts";

const ZBAY_ICONS = { "zbay.svg": "favicon.svg", "zbay-180.png": "apple-touch-icon.png" };
const statuses = (result: AuditResult) => Object.fromEntries(result.checks.map((c) => [c.id, c.status]));
const where = (result: AuditResult, check: string) =>
  result.findings.filter((f) => f.check === check).map((f) => `${f.file}:${f.line} ${f.match}`);

function cli(args: string[], options: { cwd?: string; env?: Record<string, string> } = {}) {
  const run = Bun.spawnSync([process.execPath, join(repoRoot, "bin/zsuite-ui.ts"), ...args], {
    stderr: "pipe",
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
  });
  return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
}

const git = (dir: string, ...args: string[]) =>
  Bun.spawnSync(["git", "-c", "user.name=test", "-c", "user.email=test@example.com", "-C", dir, ...args]);

describe("manifest", () => {
  test("holds only what the audit reads; the version and pins come from package.json", () => {
    expect(Object.keys(manifest).sort()).toEqual(["apps", "cssImports", "forbiddenPatterns", "rootAttributes", "scan", "themeColor"]);
    for (const values of Object.values(manifest.rootAttributes)) expect(Array.isArray(values)).toBe(true);
  });

  test("the plugin's version is the package's", async () => {
    expect((await Bun.file(join(repoRoot, ".claude-plugin/plugin.json")).json()).version).toBe(pkg.version);
  });

  test("the README's CSS snippet is the manifest's import order", async () => {
    const snippet = manifest.cssImports
      .map((i) => `@import "${i.specifier}"${"layer" in i ? ` layer(${i.layer})` : ""};`)
      .join("\n");
    expect(await Bun.file(join(repoRoot, "README.md")).text()).toContain(snippet);
  });

  test("the skill's apply step uses every icon", async () => {
    const skill = await Bun.file(join(repoRoot, "skills/zsuite-theme/SKILL.md")).text();
    for (const [app, spec] of Object.entries(manifest.apps)) {
      for (const icon of Object.values(spec.icons ?? {})) {
        expect(skill.includes(icon) || skill.includes(icon.replace(app, "<app>"))).toBe(true);
      }
    }
  });

  test("no doc runs the bin through bunx, which could fetch an unrelated npm package", async () => {
    for (const doc of ["README.md", "skills/zsuite-theme/SKILL.md", "skills/zsuite-theme/references/cut.md"]) {
      expect(await Bun.file(join(repoRoot, doc)).text()).not.toMatch(/bunx\s+zsuite-ui|npx\s+zsuite-ui/);
    }
  });

  test("names every icon that ships in assets/icons, and only those", () => {
    const named = Object.values(manifest.apps).flatMap((app) => Object.values(app.icons ?? {}));
    expect(named.sort()).toEqual(readdirSync(join(repoRoot, "assets/icons")).sort());
  });

  const SAMPLES: Record<string, { bad: string[]; good: string[] }> = {
    "hardcoded-color-css": {
      bad: ["color: #0654ba;", "background: rgb(0 0 0);", "color: #abcd;", "fill: #0654ba80;"],
      good: ["color: var(--zs-accent-text);", "#add-button { display: none; }", "#12345 {}", "#face-id {}"],
    },
    "tailwind-palette-class": {
      bad: ['className="bg-slate-900"', 'className="hover:text-white"', 'className="border-red-500/50"'],
      good: ['className="bg-surface text-muted-foreground border-border"'],
    },
    "tailwind-arbitrary-color": { bad: ['className="bg-[#0654ba]"'], good: ['className="w-[42px] bg-(--zs-canvas)"'] },
    "rounded-class": {
      bad: ['className="rounded"', 'className="md:rounded-lg"', "  @apply px-2 rounded-md;", 'cn("px-2 rounded-md", x)', "class='p-1 rounded-full'"],
      good: ['className="rounded-none"', "const rounded = true;", "<p>The rounded look is gone</p>", "isRounded(corner)"],
    },
    "legacy-theme-colors": { bad: ["  --color-accent: #0654ba;"], good: ["  --color-brand: var(--zs-accent-text);"] },
    "outline-none-without-focus": {
      bad: ['className="outline-none"', "  outline: none;"],
      good: ['className="outline-none focus-visible:ring-2"'],
    },
    "font-family-override": {
      bad: ["  font-family: Inter;", "style={{ fontFamily: 'x' }}", 'className="font-[Inter]"'],
      good: ["  font-family: var(--zs-font-sans);", 'className="font-[600]"'],
    },
  };

  test.each(manifest.forbiddenPatterns.map((p) => [p.id, p] as const))("%s compiles and matches its samples", (id, pattern) => {
    const regex = new RegExp(pattern.regex);
    expect(["warn", "fail"]).toContain(pattern.severity);
    expect(pattern.message.length).toBeGreaterThan(0);
    expect(pattern.fix.length).toBeGreaterThan(0);
    for (const line of SAMPLES[id]?.bad ?? []) expect(regex.test(line)).toBe(true);
    for (const line of SAMPLES[id]?.good ?? []) expect(regex.test(line)).toBe(false);
  });
});

describe("audit of an app that applies the theme", () => {
  let dir = "";
  beforeAll(() => {
    dir = stageFixture("applied-app", { icons: ZBAY_ICONS });
  });

  test("passes every check with full coverage", () => {
    const result = audit(dir);
    expect(result.rules).toBe(pkg.version);
    expect(result.app).toBe("zbay");
    expect(result.checks.filter((c) => c.status !== "pass")).toEqual([]);
    expect(result.coverage).toBe(100);
  });

  test("exits 0 and prints JSON for machines", () => {
    const { code, out } = cli(["audit", dir, "--json"]);
    expect(code).toBe(0);
    expect(JSON.parse(out).coverage).toBe(100);
  });

  test("fails the favicon check when the icon is not the Cut one", () => {
    const bare = stageFixture("applied-app");
    expect(statuses(audit(bare)).favicon).toBe("fail");
  });

  test("compares the pinned tag with the remote's tags", () => {
    const remote = join(repoRoot, "tests/.tmp/remote");
    rmSync(remote, { recursive: true, force: true });
    mkdirSync(remote, { recursive: true });
    git(remote, "init", "-q");
    git(remote, "commit", "-q", "--allow-empty", "-m", "release");
    git(remote, "tag", "v0.1.0");
    git(remote, "tag", "v0.2.0");
    process.env.ZSUITE_UI_REMOTE = remote;
    try {
      const behind = audit(dir, { remote: true }).checks.find((c) => c.id === "remote-version");
      expect(behind).toMatchObject({ status: "warn", summary: "v0.1.0 is pinned; v0.2.0 is available." });
      git(remote, "tag", "-d", "v0.2.0");
      expect(audit(dir, { remote: true }).checks.at(-1)).toMatchObject({ id: "remote-version", status: "pass" });
      process.env.ZSUITE_UI_REMOTE = join(remote, "missing");
      expect(audit(dir, { remote: true }).checks.at(-1)?.status).toBe("warn");
    } finally {
      delete process.env.ZSUITE_UI_REMOTE;
    }
  });
});

describe("favicon", () => {
  const HEAD = `<meta name="theme-color" content="#eef1f5" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />`;
  const withLinks = (links: string, icons: Record<string, string> = ZBAY_ICONS) => {
    const dir = stageFixture("applied-app", { icons });
    const html = readFileSync(join(dir, "index.html"), "utf8").replace(/<link rel="icon"[^>]*>/, links);
    writeFileSync(join(dir, "index.html"), html.replace(/<meta name="theme-color"[\s\S]*?<title>/, `${HEAD}\n    <title>`));
    return audit(dir).checks.find((c) => c.id === "favicon")?.status;
  };

  test("passes when any icon link is a Cut icon, ignoring ?query and #hash", () => {
    expect(withLinks('<link rel="icon" href="/favicon.ico" /><link rel="icon" href="/favicon.svg?v=2#x" />')).toBe("pass");
  });

  test("accepts the 32px PNG and rel=\"shortcut icon\"", () => {
    const icons = { "zbay-32.png": "favicon-32.png", "zbay-180.png": "apple-touch-icon.png" };
    expect(withLinks('<link rel="shortcut icon" href="favicon-32.png" />', icons)).toBe("pass");
  });

  test("fails when no icon link is a Cut icon", () => {
    expect(withLinks('<link rel="icon" href="/favicon.ico" />')).toBe("fail");
  });

  test("never reads outside the app dir", () => {
    expect(withLinks('<link rel="icon" href="/../../../../assets/icons/zbay.svg" />', {})).toBe("fail");
  });
});

describe("what the patterns skip", () => {
  const CSS = `.a:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--ui-ring);
}
.b {
  &:focus-visible {
    outline: none;
  }
}
* { outline: none }
/*
  outline: none here is prose, and so is #0654ba
*/
.c { outline: none; }
`;
  let result: AuditResult;
  beforeAll(() => {
    const dir = stageFixture("applied-app", { icons: ZBAY_ICONS });
    writeFileSync(join(dir, "src/focus.css"), CSS);
    result = audit(dir);
  });

  test("outline: none inside a focus-visible rule, even across lines and nesting", () => {
    expect(where(result, "outline-none-without-focus")).toEqual(["src/focus.css:10 outline: none", "src/focus.css:14 outline: none"]);
  });

  test("block comments, while still checking lines that start with *", () => {
    expect(where(result, "hardcoded-color-css")).toEqual([]);
  });
});

describe("the command line", () => {
  let dir = "";
  beforeAll(() => {
    dir = stageFixture("applied-app", { icons: ZBAY_ICONS });
  });

  test("--help prints usage and exits 0", () => {
    for (const args of [["--help"], ["audit", "--help"], ["-h"]]) {
      const { code, out } = cli(args);
      expect(code).toBe(0);
      expect(out).toContain("Usage: zsuite-ui audit");
    }
  });

  test("exits 2 for --app with no value, an unknown option or a stray argument", () => {
    expect(cli(["audit", dir, "--app"]).code).toBe(2);
    expect(cli(["audit", dir, "--app", "--json"]).code).toBe(2);
    expect(cli(["audit", dir, "--bogus"]).code).toBe(2);
    expect(cli(["audit", dir, "extra"]).code).toBe(2);
    expect(cli(["lint", dir]).code).toBe(2);
  });

  test("--remote passes the URL after --, so it cannot become a git option", () => {
    const repo = join(repoRoot, "tests/.tmp/cwd-repo");
    const marker = join(repoRoot, "tests/.tmp/marker");
    rmSync(repo, { recursive: true, force: true });
    rmSync(marker, { force: true });
    mkdirSync(repo, { recursive: true });
    git(repo, "init", "-q");
    git(repo, "remote", "add", "origin", join(repoRoot, "tests/.tmp/no-such-remote"));
    const { out } = cli(["audit", dir, "--remote", "--json"], {
      cwd: repo,
      env: { ZSUITE_UI_REMOTE: `--upload-pack=touch ${marker}` },
    });
    expect(existsSync(marker)).toBe(false);
    expect(JSON.parse(out).checks.at(-1)).toMatchObject({ id: "remote-version", status: "warn" });
  });

  test("--remote warns instead of crashing when git is missing", () => {
    const { code, out } = cli(["audit", dir, "--remote", "--json"], { env: { PATH: join(repoRoot, "tests/.tmp/empty-path") } });
    expect(code).toBe(0);
    expect(JSON.parse(out).checks.at(-1)).toMatchObject({ id: "remote-version", status: "warn" });
  });
});

describe("failure paths and limits", () => {
  const staged = (files: Record<string, string> = {}) => {
    const dir = stageFixture("applied-app", { icons: ZBAY_ICONS });
    for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
    return dir;
  };
  const SNIPPET = readFileSync(join(repoRoot, "tests/fixtures/applied-app/src/styles.css"), "utf8");
  const cssIssues = (styles: string) =>
    audit(staged({ "src/styles.css": styles })).findings.filter((f) => f.check === "css-imports").map((f) => f.message);

  test("fails imports out of order", () => {
    const [layer, tailwind, web, theme, bridge] = SNIPPET.trim().split("\n");
    expect(cssIssues([layer, tailwind, theme, web, bridge].join("\n"))).toEqual([
      expect.stringContaining('"@zsuite/ui/theme.css" is out of order'),
    ]);
  });

  test("fails web.css outside the components layer, and the theme inside another layer", () => {
    const wrong = SNIPPET.replace("web.css\" layer(components)", "web.css\"").replace("theme.css\"", "theme.css\" layer(base)");
    expect(cssIssues(wrong)).toEqual([
      'Import "@ui-sdk/core/web.css" with layer(components).',
      'Import "@zsuite/ui/theme.css" without layer(base).',
    ]);
  });

  test("exits 0 when the only problems are warnings", () => {
    const dir = staged({ "src/Card.tsx": 'export const Card = () => <div className="rounded-lg" />;\n' });
    const { code, out } = cli(["audit", dir]);
    expect(code).toBe(0);
    expect(out).toContain("rounded-class               WARN");
  });

  test("exits 2 when there is no web app", () => {
    const empty = join(repoRoot, "tests/.tmp/empty-app");
    rmSync(empty, { recursive: true, force: true });
    mkdirSync(join(empty, "index.html"), { recursive: true });
    writeFileSync(join(empty, "package.json"), "{}");
    const { code, err } = cli(["audit", empty]);
    expect(code).toBe(2);
    expect(err).toContain("No web app found");
  });

  test("does not follow a web app that links outside the app dir", () => {
    const app = join(repoRoot, "tests/.tmp/linked-app");
    rmSync(app, { recursive: true, force: true });
    mkdirSync(join(app, "apps"), { recursive: true });
    symlinkSync(stageFixture("applied-app"), join(app, "apps/web"), "dir");
    expect(cli(["audit", app]).code).toBe(2);
  });

  test("skips files over 1MB and stays linear on pathological input", () => {
    const big = `.x { color: #0654ba; }\n${" ".repeat(1_100_000)}`;
    const nasty = `@import "a" ${"x".repeat(200_000)}\n<link ${"<link ".repeat(50_000)}`;
    const started = performance.now();
    const result = audit(staged({ "src/big.css": big, "src/nasty.css": nasty }));
    expect(performance.now() - started).toBeLessThan(2_000);
    expect(result.findings.some((f) => f.file === "src/big.css")).toBe(false);
  });

  test("keeps a stable JSON shape", () => {
    const { out } = cli(["audit", staged(), "--json"]);
    const json = JSON.parse(out);
    expect(Object.keys(json)).toEqual(["app", "appDir", "webDir", "rules", "coverage", "checks", "findings"]);
    for (const check of json.checks) {
      expect(["id", "status", "summary", "fix"]).toEqual(expect.arrayContaining(Object.keys(check)));
    }
  });
});

describe("audit of a legacy app (shadcn on base-ui, plus an @theme palette)", () => {
  let dir = "";
  let result: AuditResult;
  beforeAll(() => {
    dir = stageFixture("legacy-app");
    result = audit(dir);
  });

  test("finds the web app in the monorepo and infers znab", () => {
    expect(result.webDir).toBe("apps/web");
    expect(result.app).toBe("znab");
  });

  test("asks for the package's own install spec and @ui-sdk pin", () => {
    const messages = result.findings.filter((f) => f.check === "dependency").map((f) => f.message);
    expect(messages[0]).toContain(`github:SirZach/zsuite-ui#v${pkg.version}`);
    expect(messages[1]).toContain(`exactly ${pkg.peerDependencies["@ui-sdk/core"]}`);
  });

  test("fails the theme checks and warns on the softer patterns", () => {
    expect(statuses(result)).toEqual({
      dependency: "fail",
      "css-imports": "fail",
      "root-attributes": "fail",
      favicon: "fail",
      "hardcoded-color-css": "fail",
      "hardcoded-color-ts": "warn",
      "tailwind-palette-class": "fail",
      "tailwind-arbitrary-color": "fail",
      "rounded-class": "warn",
      "font-family-override": "warn",
      "legacy-shadcn-tokens": "fail",
      "legacy-theme-colors": "fail",
      "legacy-dark-class": "warn",
      "outline-none-without-focus": "fail",
      "legacy-ui-import": "warn",
    });
    expect(result.coverage).toBe(17);
  });

  test("reports findings with file and line", () => {
    expect(where(result, "hardcoded-color-css")).toEqual([
      "apps/web/src/styles.css:4 #f7f7f8",
      "apps/web/src/styles.css:5 #0654ba",
    ]);
    expect(where(result, "tailwind-palette-class")).toEqual([
      "apps/web/src/components/ui/button.tsx:5 bg-slate-900",
      "apps/web/src/components/ui/button.tsx:5 text-white",
    ]);
    expect(where(result, "tailwind-arbitrary-color")).toEqual(["apps/web/src/routes/budget.tsx:5 bg-[#0654ba]"]);
    expect(where(result, "outline-none-without-focus")).toEqual(["apps/web/src/components/ui/button.tsx:5 outline-none"]);
    expect(where(result, "legacy-dark-class")).toHaveLength(2);
    expect(where(result, "legacy-shadcn-tokens")).toContain("apps/web/src/styles/globals.css:20 hsl(var(--");
  });

  test("leaves the .dark class to legacy-dark-class", () => {
    const root = result.findings.filter((f) => f.check === "root-attributes").map((f) => f.message);
    expect(root.some((m) => m.includes("dark"))).toBe(false);
    expect(root).toHaveLength(2);
  });

  test("checks the imported stylesheet and counts legacy UI imports", () => {
    const missing = result.findings.filter((f) => f.check === "css-imports");
    expect(missing.every((f) => f.file === "apps/web/src/styles/globals.css")).toBe(true);
    expect(missing).toHaveLength(4);
    expect(result.checks.find((c) => c.id === "legacy-ui-import")?.summary).toBe("3 import(s) from 3 module(s)");
  });

  test("--app overrides the inferred app", () => {
    const zbay = audit(dir, { app: "zbay" });
    expect(zbay.findings.some((f) => f.check === "favicon" && f.message.includes("zbay.svg"))).toBe(true);
  });

  test("exits 1 and prints the table, coverage and findings", () => {
    const { code, out } = cli(["audit", dir]);
    expect(code).toBe(1);
    expect(out).toContain("  dependency                  FAIL");
    expect(out).toContain("Coverage 17% (0 pass, 5 warn, 10 fail)");
    expect(out).toContain("apps/web/src/styles.css:5  #0654ba");
  });

  test("rejects an unknown app", () => {
    expect(cli(["audit", dir, "--app", "nope"]).code).toBe(2);
  });
});
