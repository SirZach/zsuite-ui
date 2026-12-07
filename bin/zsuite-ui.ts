#!/usr/bin/env bun
// zsuite-ui audit: checks whether an app applies the zsuite theme, from manifest.json's rules.
import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import manifest from "../manifest.json";
import pkg from "../package.json";

type Severity = "warn" | "fail";
type Status = "pass" | Severity;
type Pattern = (typeof manifest.forbiddenPatterns)[number];
type AppSpec = (typeof manifest.apps)[keyof typeof manifest.apps];

interface Finding {
  check: string;
  severity: Severity;
  message: string;
  file?: string;
  line?: number;
  match?: string;
}

interface Check {
  id: string;
  status: Status;
  summary: string;
  fix?: string;
}

export interface AuditResult {
  app: string | null;
  appDir: string;
  webDir: string;
  rules: string;
  coverage: number;
  checks: Check[];
  findings: Finding[];
}

type Issue = Omit<Finding, "check">;
/** What a check found: its issues, the summary when it has some, and the summary when it passes. */
type Outcome = { issues: Issue[]; summary: string; pass: string; fix?: string };

interface Context {
  appDir: string;
  webDir: string;
  app: string | null;
  spec: AppSpec | undefined;
  deps: Record<string, string>;
  usesTailwind: boolean;
  /** Scanned files, relative to webDir. */
  files: string[];
  /** A scanned file's text, read once. */
  read(file: string): string;
  /** A webDir file as reported: relative to appDir. */
  where(file: string): string;
  /** index.html's <html> attributes, <link>s and <meta>s. */
  page: Page;
  /** The real path of a file inside the app dir, or null for anything else. */
  inside(path: string): string | null;
}

type Attributes = Record<string, string>;
type Page = { html: Attributes; links: Attributes[]; metas: Attributes[] };

const packageRoot = join(import.meta.dir, "..");
/** The GitHub owner/repo this package installs from, and what the audit asks apps to pin. */
const repo = pkg.repository.url.replace(/^git\+|\.git$/g, "");
const install = `github:${repo.replace("https://github.com/", "")}#v${pkg.version}`;
const uiSdkPins = Object.entries(pkg.peerDependencies).filter(([name]) => name.startsWith("@ui-sdk/"));
const RANK: Record<Status, number> = { pass: 0, warn: 1, fail: 2 };
const LINE_COMMENT = /^\s*\/\//;
/** Block comments blanked to spaces, so line numbers and offsets still match. */
const blankComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));

const worst = (issues: Issue[]): Status =>
  issues.reduce<Status>((a, { severity }) => (RANK[severity] > RANK[a] ? severity : a), "pass");

function readJson(path: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/** Files over this size (bundles, fixtures) are not scanned. */
const MAX_BYTES = 1_000_000;

/** The real path of `path` when it is a file (or a directory) inside `root`, else null. */
function inside(root: string, path: string, kind: "file" | "dir" = "file"): string | null {
  try {
    const real = realpathSync(path);
    const stat = statSync(real);
    const isKind = kind === "file" ? stat.isFile() : stat.isDirectory();
    return isKind && (real === root || real.startsWith(root + sep)) ? real : null;
  } catch {
    return null;
  }
}

const isWebPackage = (root: string, dir: string) =>
  inside(root, dir, "dir") === dir && !!inside(root, join(dir, "index.html")) && !!inside(root, join(dir, "package.json"));

/** The app's web package: the app dir itself, or apps/web, or the first apps/* or packages/* with an index.html. */
function findWebDir(root: string): string | null {
  if (isWebPackage(root, root)) return root;
  const candidates = ["apps", "packages"].flatMap((group) => {
    const dir = join(root, group);
    if (!inside(root, dir, "dir")) return [];
    return readdirSync(dir).sort().map((name) => join(dir, name)).filter((d) => isWebPackage(root, d));
  });
  return candidates.find((dir) => basename(dir) === "web") ?? candidates[0] ?? null;
}

function packages(dirs: string[]) {
  const deps: Record<string, string> = {};
  const names: string[] = [];
  for (const pkg of dirs.map((dir) => readJson(join(dir, "package.json")))) {
    if (!pkg) continue;
    if (typeof pkg.name === "string") names.push(pkg.name);
    for (const field of ["dependencies", "devDependencies", "peerDependencies"]) {
      Object.assign(deps, (pkg[field] as Record<string, string> | undefined) ?? {});
    }
  }
  return { deps, names };
}

/** The first manifest app whose match words appear in a package name or directory name. */
function inferApp(hints: string[]): string | null {
  const haystack = hints.join(" ").toLowerCase();
  return Object.entries(manifest.apps).find(([, spec]) => spec.match.some((w) => haystack.includes(w)))?.[0] ?? null;
}

function walk(dir: string, root: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!manifest.scan.skipDirs.includes(entry.name)) walk(join(dir, entry.name), root, out);
    } else if (entry.isFile() && statSync(join(dir, entry.name)).size <= MAX_BYTES) {
      out.push(relative(root, join(dir, entry.name)));
    }
  }
  return out;
}

function parsePage(html: string): Page {
  const page: Page = { html: {}, links: [], metas: [] };
  const attributes = (el: HTMLRewriterTypes.Element) =>
    Object.fromEntries([...el.attributes].map(([name, value]) => [name.toLowerCase(), value]));
  new HTMLRewriter()
    .on("html", {
      element(el) {
        page.html = attributes(el);
      },
    })
    .on("link", { element: (el) => void page.links.push(attributes(el)) })
    .on("meta", { element: (el) => void page.metas.push(attributes(el)) })
    .transform(html);
  return page;
}

const pinnedTag = (spec: string | undefined) => spec?.match(/#(v\d+\.\d+\.\d+[\w.-]*)$/)?.[1] ?? null;

function context(dir: string, app: string | undefined): Context {
  const appDir = realpathSync(dir);
  const webDir = findWebDir(appDir);
  if (!webDir) throw new Error(`No web app found in ${dir}: expected index.html and package.json, or apps/*/index.html.`);
  const { deps, names } = packages([appDir, webDir]);
  const id = app ?? inferApp([...names, basename(appDir), basename(webDir)]);
  const cache = new Map<string, string>();
  return {
    appDir,
    webDir,
    app: id,
    spec: id ? manifest.apps[id as keyof typeof manifest.apps] : undefined,
    deps,
    usesTailwind: "tailwindcss" in deps,
    files: walk(webDir, webDir).filter((file) => !manifest.scan.ignore.some((g) => new Bun.Glob(g).match(file))),
    read(file) {
      let text = cache.get(file);
      if (text === undefined) {
        text = readFileSync(join(webDir, file), "utf8");
        cache.set(file, text);
      }
      return text;
    },
    where: (file) => relative(appDir, join(webDir, file)) || ".",
    page: parsePage(readFileSync(join(webDir, "index.html"), "utf8")),
    inside: (path) => inside(appDir, path),
  };
}

/** @zsuite/ui from a tag, and @ui-sdk pinned exactly. */
function checkDependency({ deps }: Context): Outcome {
  const issues: Issue[] = [];
  const zsuite = deps["@zsuite/ui"];
  if (!zsuite) {
    issues.push({ severity: "fail", message: `@zsuite/ui is not a dependency. Add "${install}".` });
  } else if (!pinnedTag(zsuite)) {
    issues.push({ severity: "warn", message: `@zsuite/ui is "${zsuite}", not pinned to a tag such as ${install}.` });
  }
  for (const [name, version] of uiSdkPins) {
    if (deps[name] !== version) {
      const now = deps[name] ? `"${deps[name]}"` : "missing";
      issues.push({ severity: "fail", message: `${name} is ${now}; pin it to exactly ${version}.` });
    }
  }
  return { issues, summary: `${issues.length} dependency problem(s)`, pass: `@zsuite/ui ${zsuite}` };
}

type Import = { specifier: string; layer: string | null; line: number };

/** The @import lines of a stylesheet, one per line as written, comments skipped. */
function cssImports(text: string): Import[] {
  return blankComments(text)
    .split("\n")
    .flatMap((line, i) => {
      const m = /^\s*@import\s+(?:url\()?["']([^"']+)["']\)?([^;]*)/.exec(line);
      if (!m) return [];
      return [{ specifier: m[1] ?? "", layer: /layer\(\s*([\w.-]+)\s*\)/.exec(m[2] ?? "")?.[1] ?? null, line: i + 1 }];
    });
}

/** The documented import order, in the stylesheet that pulls in the theme. */
function checkCssImports(ctx: Context): Outcome {
  const issues: Issue[] = [];
  const required = manifest.cssImports.filter((entry) => ctx.usesTailwind || !("tailwind" in entry));
  const sheets = ctx.files.filter((f) => f.endsWith(".css")).map((file) => ({ file, imports: cssImports(ctx.read(file)) }));
  // The sheet with the theme, else the Tailwind or @ui-sdk one the app's code imports.
  const code = ctx.files.filter((f) => /\.[jt]sx?$/.test(f)).map(ctx.read).join("\n");
  const imported = ({ file }: { file: string }) => code.includes(`/${basename(file)}"`) || code.includes(`/${basename(file)}'`);
  const candidates = sheets.filter((s) => s.imports.some((i) => i.specifier === "tailwindcss" || i.specifier.startsWith("@ui-sdk/")));
  const entry =
    sheets.find((s) => s.imports.some((i) => i.specifier === "@zsuite/ui/theme.css")) ??
    candidates.find(imported) ??
    candidates[0];
  if (!entry) {
    issues.push({ severity: "fail", message: "No stylesheet imports @zsuite/ui/theme.css." });
    return { issues, summary: "1 import problem(s)", pass: "" };
  }
  const file = ctx.where(entry.file);
  let last = -1;
  for (const want of required) {
    const at = entry.imports.findIndex((i) => i.specifier === want.specifier);
    const found = entry.imports[at];
    if (!found) {
      issues.push({ severity: "fail", file, message: `Missing @import "${want.specifier}".` });
      continue;
    }
    const line = found.line;
    if (at < last) {
      const order = required.map((r) => r.specifier).join(", ");
      issues.push({ severity: "fail", file, line, message: `"${want.specifier}" is out of order. Expected: ${order}.` });
    }
    const wantLayer = "layer" in want ? want.layer : null;
    if (ctx.usesTailwind && wantLayer && found.layer !== wantLayer) {
      issues.push({ severity: "fail", file, line, message: `Import "${want.specifier}" with layer(${wantLayer}).` });
    }
    if (!wantLayer && found.layer && !(want.specifier.endsWith("theme.css") && found.layer === "components")) {
      issues.push({ severity: "fail", file, line, message: `Import "${want.specifier}" without layer(${found.layer}).` });
    }
    last = Math.max(last, at);
  }
  return { issues, summary: `${issues.length} import problem(s)`, pass: `${file} in order` };
}

/** Density on <html>, and the color scheme through data-color-scheme. */
function checkRootAttributes(ctx: Context): Outcome {
  const issues: Issue[] = [];
  const file = ctx.where("index.html");
  const html = ctx.page.html;
  const density = html["data-density"];
  const densities = manifest.rootAttributes["data-density"];
  if (density === undefined) {
    issues.push({ severity: "fail", file, message: `<html> has no data-density (${densities.join(" | ")}).` });
  } else if (!densities.includes(density)) {
    issues.push({ severity: "fail", file, message: `data-density="${density}" is not one of ${densities.join(", ")}.` });
  } else if (ctx.spec && density !== ctx.spec.density) {
    issues.push({ severity: "warn", file, message: `${ctx.app} is a ${ctx.spec.density} app; <html> has data-density="${density}".` });
  }
  const scheme = html["data-color-scheme"];
  const schemes = manifest.rootAttributes["data-color-scheme"];
  if (scheme !== undefined && !schemes.includes(scheme)) {
    issues.push({ severity: "fail", file, message: `data-color-scheme="${scheme}" is not one of ${schemes.join(", ")}.` });
  }
  const usesColorScheme = ctx.files.some((f) => /\.[jt]sx?$/.test(f) && ctx.read(f).includes("createColorScheme"));
  if (scheme === undefined && !usesColorScheme) {
    issues.push({ severity: "warn", file, message: "No data-color-scheme and no createColorScheme: the app can only follow the OS." });
  }
  return { issues, summary: `${issues.length} root attribute problem(s)`, pass: `data-density="${density}"` };
}

/** The Cut icons, byte for byte, and theme-color from the canvas. */
function checkFavicon(ctx: Context): Outcome {
  const issues: Issue[] = [];
  const file = ctx.where("index.html");
  const resolveHref = (href: string) => {
    const path = href.replace(/[?#].*$/, "").replace(/^\//, "");
    return ctx.inside(join(ctx.webDir, "public", path)) ?? ctx.inside(join(ctx.webDir, path));
  };
  const isIcon = (path: string, icon: string) => readFileSync(path).equals(readFileSync(join(packageRoot, "assets/icons", icon)));
  /** Passes when any <link rel> is one of the icons. */
  const compare = (rel: string, icons: string[], severity: Severity) => {
    const source = `@zsuite/ui/icons/${icons[0]}`;
    const links = ctx.page.links.filter((l) => l.href && (l.rel ?? "").toLowerCase().split(/\s+/).includes(rel));
    const paths = links.map((l) => resolveHref(l.href ?? ""));
    if (paths.some((path) => path && icons.some((icon) => isIcon(path, icon)))) return;
    const hrefs = links.map((l) => l.href).join(", ");
    if (links.length === 0) issues.push({ severity, file, message: `No <link rel="${rel}">; link ${source}, copied to public/.` });
    else if (!paths.some(Boolean)) issues.push({ severity, file, message: `${hrefs} not found in the app; copy ${source} to public/.` });
    else issues.push({ severity, file, message: `${hrefs} is not the Cut icon; copy ${source} over it.` });
  };
  const icons = ctx.spec?.icons;
  if (!icons) {
    issues.push({ severity: "warn", file, message: `No Cut favicon for ${ctx.app ?? "an unknown app"} yet; pass --app if this is znab or zbay.` });
  } else {
    compare("icon", [icons.favicon, icons.favicon32], "fail");
    compare("apple-touch-icon", [icons.appleTouch], "warn");
  }
  const themeColors = ctx.page.metas.filter((m) => m.name === "theme-color");
  const allowed = Object.values(manifest.themeColor);
  if (themeColors.length === 0) {
    issues.push({ severity: "warn", file, message: `No <meta name="theme-color">; use ${allowed.join(" (light) and ")} (dark).` });
  }
  for (const meta of themeColors) {
    if (!allowed.includes((meta.content ?? "").toLowerCase())) {
      issues.push({ severity: "fail", file, message: `theme-color ${meta.content} is not the zsuite canvas (${allowed.join(", ")}).` });
    }
  }
  return { issues, summary: `${issues.length} icon problem(s)`, pass: icons ? `${icons.favicon} and theme-color` : "ok" };
}

/** The selectors of the CSS blocks open at `offset`, outermost first. */
function selectorsAt(css: string, offset: number): string[] {
  const open: string[] = [];
  let start = 0;
  for (let i = 0; i < offset; i++) {
    const c = css[i];
    if (c === "{") open.push(css.slice(start, i));
    else if (c === "}") open.pop();
    if (c === "{" || c === "}" || c === ";") start = i + 1;
  }
  return open;
}

/** One forbidden pattern, with file:line for every match. */
function checkPattern(ctx: Context, pattern: Pattern): Outcome {
  const regex = new RegExp(pattern.regex, "g");
  const globs = pattern.globs.map((g) => new Bun.Glob(g));
  const skip = "skipInSelector" in pattern ? pattern.skipInSelector : null;
  const issues: Issue[] = [];
  const modules = new Set<string>();
  for (const file of ctx.files.filter((f) => globs.some((g) => g.match(f)))) {
    const text = blankComments(ctx.read(file));
    const isCss = file.endsWith(".css");
    let lineStart = 0;
    text.split("\n").forEach((line, i) => {
      const at = lineStart;
      lineStart += line.length + 1;
      if (LINE_COMMENT.test(line)) return;
      for (const match of line.matchAll(regex)) {
        if (skip && isCss && selectorsAt(text, at + (match.index ?? 0)).some((s) => s.includes(skip))) continue;
        if ("count" in pattern && match[1]) modules.add(match[1]);
        const shown = (match[1] ?? match[0]).trim().slice(0, 80);
        issues.push({ severity: pattern.severity as Severity, file: ctx.where(file), line: i + 1, match: shown, message: pattern.message });
      }
    });
  }
  const summary =
    "count" in pattern
      ? `${issues.length} import(s) from ${modules.size} module(s)`
      : `${issues.length} finding(s) in ${new Set(issues.map((r) => r.file)).size} file(s)`;
  return { issues, summary, pass: "none", fix: pattern.fix };
}

/** The pinned tag against the repository's tags. */
function checkRemote(ctx: Context): Outcome {
  const issues: Issue[] = [];
  const url = process.env.ZSUITE_UI_REMOTE ?? repo;
  const pinned = pinnedTag(ctx.deps["@zsuite/ui"]);
  let listed: string | null = null;
  try {
    const run = Bun.spawnSync(["git", "ls-remote", "--tags", "--refs", "--", url], {
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      timeout: 10_000,
      stderr: "pipe",
    });
    if (run.success) listed = run.stdout.toString();
  } catch {
    // git is not installed: reported below like an unreachable remote.
  }
  const tags = [...(listed ?? "").matchAll(/refs\/tags\/(v\d+\.\d+\.\d+[\w.-]*)/g)]
    .map((m) => m[1] ?? "")
    .sort((a, b) => Bun.semver.order(a.slice(1), b.slice(1)));
  const latest = tags.at(-1);
  if (listed === null) issues.push({ severity: "warn", message: `Could not list tags at ${url} (no git, no network or a 10s timeout).` });
  else if (!latest) issues.push({ severity: "warn", message: `${url} has no version tags yet.` });
  else if (!pinned) issues.push({ severity: "warn", message: `@zsuite/ui is not pinned to a tag; the latest is ${latest}.` });
  else if (!tags.includes(pinned)) issues.push({ severity: "fail", message: `${pinned} is not a tag of ${url}.` });
  else if (pinned !== latest) issues.push({ severity: "warn", message: `${pinned} is pinned; ${latest} is available.` });
  const summary = issues[0]?.message ?? `${pinned} is the latest`;
  return { issues, summary, pass: summary };
}

export function audit(appDir: string, options: { app?: string; remote?: boolean } = {}): AuditResult {
  const ctx = context(appDir, options.app);
  const outcomes: [string, Outcome][] = [
    ["dependency", checkDependency(ctx)],
    ["css-imports", checkCssImports(ctx)],
    ["root-attributes", checkRootAttributes(ctx)],
    ["favicon", checkFavicon(ctx)],
    ...manifest.forbiddenPatterns.map((p): [string, Outcome] => [p.id, checkPattern(ctx, p)]),
    ...(options.remote ? [["remote-version", checkRemote(ctx)] as [string, Outcome]] : []),
  ];
  const checks = outcomes.map(([id, { issues, summary, pass, fix }]): Check => {
    const status = worst(issues);
    return { id, status, summary: status === "pass" ? pass : summary, ...(fix ? { fix } : {}) };
  });
  const score = checks.reduce((sum, c) => sum + 1 - RANK[c.status] / 2, 0);
  return {
    app: ctx.app,
    appDir,
    webDir: relative(appDir, ctx.webDir) || ".",
    rules: pkg.version,
    coverage: Math.round((100 * score) / checks.length),
    checks,
    findings: outcomes.flatMap(([check, { issues }]) => issues.map((issue) => ({ check, ...issue }))),
  };
}

const LIMIT = 10;

function formatText(result: AuditResult): string {
  const out: string[] = [];
  const width = Math.max(...result.checks.map((c) => c.id.length)) + 2;
  out.push(`zsuite-ui audit: ${result.app ?? "unknown app"} at ${result.webDir} (rules ${result.rules})`, "");
  for (const check of result.checks) {
    out.push(`  ${check.id.padEnd(width)}${check.status.toUpperCase().padEnd(6)}${check.summary}`);
  }
  const count = (s: Status) => result.checks.filter((c) => c.status === s).length;
  out.push("", `Coverage ${result.coverage}% (${count("pass")} pass, ${count("warn")} warn, ${count("fail")} fail)`);
  for (const check of result.checks.filter((c) => c.status !== "pass")) {
    const own = result.findings.filter((f) => f.check === check.id);
    out.push("", `${check.status.toUpperCase()} ${check.id}${check.fix ? `: ${own[0]?.message}` : ""}`);
    if (check.fix) out.push(`  fix: ${check.fix}`);
    for (const f of own.slice(0, LIMIT)) {
      const where = f.file ? `${f.file}${f.line ? `:${f.line}` : ""}` : "";
      out.push(`  ${[where, check.fix ? f.match : f.message].filter(Boolean).join("  ")}`);
    }
    if (own.length > LIMIT) out.push(`  and ${own.length - LIMIT} more (--json lists all)`);
  }
  return out.join("\n");
}

const USAGE = `Usage: zsuite-ui audit [appDir] [--app znab|zbay|subplanz] [--json] [--remote]

Checks that an app applies the zsuite theme.

  appDir    The web app (index.html and package.json), or a monorepo whose apps/web, else first
            apps/* or packages/* with both, is the web app. Default: the current directory.
  --app     The app when package and directory names do not say.
  --json    { app, appDir, webDir, rules, coverage,
              checks: [{ id, status: pass|warn|fail, summary, fix? }],
              findings: [{ check, severity: warn|fail, message, file?, line?, match? }] }
            file is relative to appDir; coverage counts a pass as 1 and a warn as 0.5.
  --remote  Compare the pinned tag with the repository's latest tag.

Exit codes: 0 no check failed, 1 a check failed, 2 a usage error or no web app.`;

function main(argv: string[]): number {
  const parse = (args: string[]) =>
    parseArgs({
      args,
      allowPositionals: true,
      options: {
        app: { type: "string" },
        json: { type: "boolean" },
        remote: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const [command, appDir = ".", ...extra] = positionals;
  if (command !== "audit" || extra.length > 0) {
    console.error(USAGE);
    return 2;
  }
  if (values.app !== undefined && !(values.app in manifest.apps)) {
    console.error(`--app must be one of ${Object.keys(manifest.apps).join(", ")}.`);
    return 2;
  }
  let result: AuditResult;
  try {
    result = audit(resolve(appDir), { app: values.app, remote: values.remote });
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }
  console.log(values.json ? JSON.stringify(result, null, 2) : formatText(result));
  return result.checks.some((c) => c.status === "fail") ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
