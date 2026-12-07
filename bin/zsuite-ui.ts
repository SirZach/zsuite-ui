#!/usr/bin/env bun
// zsuite-ui audit: checks whether an app applies the zsuite theme, from manifest.json's rules.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import manifestJson from "../manifest.json";

type Manifest = typeof manifestJson;
type Severity = "warn" | "fail";
export type Status = "pass" | Severity;

export interface Finding {
  check: string;
  severity: Severity;
  message: string;
  file?: string;
  line?: number;
  match?: string;
}

export interface Check {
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

const manifest: Manifest = manifestJson;
const packageRoot = join(import.meta.dir, "..");
const RANK: Record<Status, number> = { pass: 0, warn: 1, fail: 2 };
const worst = (statuses: Status[]): Status =>
  statuses.reduce<Status>((a, b) => (RANK[b] > RANK[a] ? b : a), "pass");

function readJson(path: string): Record<string, unknown> | null {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function hasIndexHtml(dir: string) {
  return existsSync(join(dir, "index.html")) && existsSync(join(dir, "package.json"));
}

/** The app's web package: appDir itself, or the first apps/* or packages/* with an index.html. */
export function findWebDir(appDir: string): string | null {
  if (hasIndexHtml(appDir)) return appDir;
  const candidates: string[] = [];
  for (const group of ["apps", "packages"]) {
    const groupDir = join(appDir, group);
    if (!existsSync(groupDir)) continue;
    for (const name of readdirSync(groupDir).sort()) {
      if (hasIndexHtml(join(groupDir, name))) candidates.push(join(groupDir, name));
    }
  }
  return candidates.find((dir) => basename(dir) === "web") ?? candidates[0] ?? null;
}

type Deps = Record<string, string>;

function dependenciesOf(dirs: string[]): { deps: Deps; names: string[] } {
  const deps: Deps = {};
  const names: string[] = [];
  for (const dir of dirs) {
    const pkg = readJson(join(dir, "package.json"));
    if (!pkg) continue;
    if (typeof pkg.name === "string") names.push(pkg.name);
    for (const field of ["dependencies", "devDependencies", "peerDependencies"]) {
      Object.assign(deps, (pkg[field] as Deps | undefined) ?? {});
    }
  }
  return { deps, names };
}

/** The app from --app, else the first manifest app whose match words appear in a package name or directory. */
export function inferApp(hints: string[]): string | null {
  const haystack = hints.join(" ").toLowerCase();
  for (const [app, spec] of Object.entries(manifest.apps)) {
    if (spec.match.some((word) => haystack.includes(word))) return app;
  }
  return null;
}

function walk(dir: string, root: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!manifest.scan.skipDirs.includes(entry.name)) walk(join(dir, entry.name), root, out);
    } else if (entry.isFile()) {
      out.push(relative(root, join(dir, entry.name)));
    }
  }
  return out;
}

const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*)/;

function htmlAttributes(html: string, tag: string): Record<string, string>[] {
  const found: Record<string, string>[] = [];
  for (const [, attrs] of html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, "gi"))) {
    const record: Record<string, string> = {};
    for (const [, name, value] of (attrs ?? "").matchAll(/([\w:-]+)(?:\s*=\s*"([^"]*)")?/g)) {
      record[(name ?? "").toLowerCase()] = value ?? "";
    }
    found.push(record);
  }
  return found;
}

function sha256(path: string) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function pinnedTag(spec: string | undefined) {
  return spec?.match(/#(v\d+\.\d+\.\d+[\w.-]*)$/)?.[1] ?? null;
}

export function audit(appDir: string, options: { app?: string; remote?: boolean } = {}): AuditResult {
  const webDir = findWebDir(appDir);
  if (!webDir) throw new Error(`No web app found in ${appDir}: expected index.html and package.json, or apps/*/index.html.`);

  const checks: Check[] = [];
  const findings: Finding[] = [];
  const rel = (path: string) => relative(appDir, path) || ".";
  const webRel = (file: string) => rel(join(webDir, file));
  const add = (check: Omit<Check, "status">, results: Omit<Finding, "check">[], pass = "ok") => {
    const status = worst(results.map((r) => r.severity));
    checks.push({ ...check, status, summary: status === "pass" ? pass : check.summary });
    for (const result of results) findings.push({ check: check.id, ...result });
  };

  const { deps, names } = dependenciesOf([appDir, webDir]);
  const app = options.app ?? inferApp([...names, basename(appDir), basename(webDir)]);
  const appSpec = app ? manifest.apps[app as keyof Manifest["apps"]] : undefined;
  const usesTailwind = "tailwindcss" in deps;
  const files = walk(webDir, webDir).filter((file) => !manifest.scan.ignore.some((g) => new Bun.Glob(g).match(file)));
  const read = (file: string) => readFileSync(join(webDir, file), "utf8");

  // 1. dependency: @zsuite/ui from a tag, @ui-sdk pinned exactly.
  {
    const results: Omit<Finding, "check">[] = [];
    const zsuite = deps["@zsuite/ui"];
    if (!zsuite) {
      results.push({ severity: "fail", message: `@zsuite/ui is not a dependency. Add "${manifest.install}".` });
    } else if (!pinnedTag(zsuite)) {
      results.push({ severity: "warn", message: `@zsuite/ui is "${zsuite}", not pinned to a tag such as ${manifest.install}.` });
    }
    for (const pkg of manifest.uiSdk.packages) {
      if (deps[pkg] !== manifest.uiSdk.version) {
        results.push({
          severity: "fail",
          message: `${pkg} is ${deps[pkg] ? `"${deps[pkg]}"` : "missing"}; pin it to exactly ${manifest.uiSdk.version}.`,
        });
      }
    }
    add({ id: "dependency", summary: `${results.length} dependency problem(s)` }, results, `@zsuite/ui ${zsuite}`);
  }

  // 2. css-imports: the documented order, in the stylesheet that pulls in the theme.
  {
    const results: Omit<Finding, "check">[] = [];
    const required = manifest.cssImports.filter((entry) => usesTailwind || !("tailwind" in entry));
    const cssFiles = files.filter((file) => file.endsWith(".css"));
    const parse = (file: string) => {
      const text = read(file);
      return [...text.matchAll(/@import\s+(?:url\()?["']([^"']+)["']\)?\s*([^;]*);/g)].map((m) => ({
        specifier: m[1] ?? "",
        layer: m[2]?.match(/layer\(\s*([\w.-]+)\s*\)/)?.[1] ?? null,
        line: text.slice(0, m.index).split("\n").length,
      }));
    };
    // The stylesheet with the theme, else the Tailwind or @ui-sdk one the app's code imports.
    const code = files.filter((f) => /\.[jt]sx?$/.test(f)).map(read).join("\n");
    const imported = (file: string) => code.includes(`/${basename(file)}"`) || code.includes(`/${basename(file)}'`);
    const candidates = cssFiles.filter((file) =>
      parse(file).some((i) => i.specifier === "tailwindcss" || i.specifier.startsWith("@ui-sdk/")),
    );
    const entry =
      cssFiles.find((file) => parse(file).some((i) => i.specifier === "@zsuite/ui/theme.css")) ??
      candidates.find(imported) ??
      candidates[0];
    if (!entry) {
      results.push({ severity: "fail", message: "No stylesheet imports @zsuite/ui/theme.css." });
    } else {
      const imports = parse(entry);
      let last = -1;
      for (const want of required) {
        const at = imports.findIndex((i) => i.specifier === want.specifier);
        const found = imports[at];
        if (!found) {
          results.push({ severity: "fail", file: webRel(entry), message: `Missing @import "${want.specifier}".` });
          continue;
        }
        if (at < last) {
          results.push({
            severity: "fail",
            file: webRel(entry),
            line: found.line,
            message: `"${want.specifier}" is out of order. Expected: ${required.map((r) => r.specifier).join(", ")}.`,
          });
        }
        const wantLayer = "layer" in want ? want.layer : null;
        if (usesTailwind && wantLayer && found.layer !== wantLayer) {
          results.push({
            severity: "fail",
            file: webRel(entry),
            line: found.line,
            message: `Import "${want.specifier}" with layer(${wantLayer}).`,
          });
        }
        if (!wantLayer && found.layer && !(want.specifier.endsWith("theme.css") && found.layer === "components")) {
          results.push({
            severity: "fail",
            file: webRel(entry),
            line: found.line,
            message: `Import "${want.specifier}" without layer(${found.layer}).`,
          });
        }
        last = Math.max(last, at);
      }
    }
    add({ id: "css-imports", summary: `${results.length} import problem(s)` }, results, `${entry ? webRel(entry) : ""} in order`);
  }

  const indexHtml = read("index.html");
  const htmlTag = htmlAttributes(indexHtml, "html")[0] ?? {};

  // 3. root-attributes: density on <html>, and the color scheme through data-color-scheme.
  {
    const results: Omit<Finding, "check">[] = [];
    const file = webRel("index.html");
    const density = htmlTag["data-density"];
    const allowedDensity = manifest.rootAttributes["data-density"].values;
    if (density === undefined) {
      results.push({ severity: "fail", file, message: `<html> has no data-density (${allowedDensity.join(" | ")}).` });
    } else if (!allowedDensity.includes(density)) {
      results.push({ severity: "fail", file, message: `data-density="${density}" is not one of ${allowedDensity.join(", ")}.` });
    } else if (appSpec && density !== appSpec.density) {
      results.push({ severity: "warn", file, message: `${app} is a ${appSpec.density} app; <html> has data-density="${density}".` });
    }
    const scheme = htmlTag["data-color-scheme"];
    const allowedScheme = manifest.rootAttributes["data-color-scheme"].values;
    if (scheme !== undefined && !allowedScheme.includes(scheme)) {
      results.push({ severity: "fail", file, message: `data-color-scheme="${scheme}" is not one of ${allowedScheme.join(", ")}.` });
    }
    if (/\bdark\b/.test(htmlTag.class ?? "")) {
      results.push({ severity: "warn", file, message: `<html class="${htmlTag.class}"> forces dark through a class; use data-color-scheme.` });
    }
    const usesColorScheme = files.some((f) => /\.[jt]sx?$/.test(f) && read(f).includes("createColorScheme"));
    if (scheme === undefined && !usesColorScheme) {
      results.push({
        severity: "warn",
        file,
        message: "No data-color-scheme and no createColorScheme: the app can only follow the OS.",
      });
    }
    add({ id: "root-attributes", summary: `${results.length} root attribute problem(s)` }, results, `data-density="${density}"`);
  }

  // 4. favicon: the Cut icons by hash, and theme-color from the canvas.
  {
    const results: Omit<Finding, "check">[] = [];
    const file = webRel("index.html");
    const links = htmlAttributes(indexHtml, "link");
    const resolve = (href: string) =>
      [join(webDir, "public", href.replace(/^\//, "")), join(webDir, href.replace(/^\//, ""))].find((p) => existsSync(p));
    const compare = (rel: string, icon: string, severity: Severity) => {
      const link = links.find((l) => l.rel?.split(/\s+/).includes(rel));
      const path = link?.href ? resolve(link.href) : undefined;
      const source = `@zsuite/ui/icons/${icon}`;
      if (!link?.href) results.push({ severity, file, message: `No <link rel="${rel}">; link ${source}, copied to public/.` });
      else if (!path) results.push({ severity, file, message: `${link.href} does not exist; copy ${source} to public/.` });
      else if (sha256(path) !== sha256(join(packageRoot, "assets/icons", icon))) {
        results.push({ severity, file, message: `${link.href} is not the Cut icon; copy ${source} over it.` });
      }
    };
    if (!appSpec?.icons) {
      results.push({ severity: "warn", file, message: `No Cut favicon for ${app ?? "an unknown app"} yet; pass --app if this is znab or zbay.` });
    } else {
      compare("icon", appSpec.icons.favicon, "fail");
      compare("apple-touch-icon", appSpec.icons.appleTouch, "warn");
    }
    const themeColors = htmlAttributes(indexHtml, "meta").filter((m) => m.name === "theme-color");
    const allowed = Object.values(manifest.themeColor);
    if (themeColors.length === 0) {
      results.push({ severity: "warn", file, message: `No <meta name="theme-color">; use ${allowed.join(" (light) and ")} (dark).` });
    }
    for (const meta of themeColors) {
      if (!allowed.includes((meta.content ?? "").toLowerCase())) {
        results.push({ severity: "fail", file, message: `theme-color ${meta.content} is not the zsuite canvas (${allowed.join(", ")}).` });
      }
    }
    add({ id: "favicon", summary: `${results.length} icon problem(s)` }, results, appSpec?.icons ? `${appSpec.icons.favicon} and theme-color` : "ok");
  }

  // 5. forbidden patterns, one check per pattern, with file:line.
  for (const pattern of manifest.forbiddenPatterns) {
    const regex = new RegExp(pattern.regex, "g");
    const globs = pattern.globs.map((g) => new Bun.Glob(g));
    const results: Omit<Finding, "check">[] = [];
    const modules = new Set<string>();
    for (const file of files) {
      if (!globs.some((g) => g.match(file))) continue;
      read(file)
        .split("\n")
        .forEach((text, i) => {
          if (COMMENT_LINE.test(text)) return;
          for (const match of text.matchAll(regex)) {
            if ("count" in pattern && match[1]) modules.add(match[1]);
            results.push({
              severity: pattern.severity as Severity,
              file: webRel(file),
              line: i + 1,
              match: (match[1] ?? match[0]).trim().slice(0, 80),
              message: pattern.message,
            });
          }
        });
    }
    const summary =
      "count" in pattern
        ? `${results.length} import(s) from ${modules.size} module(s)`
        : `${results.length} finding(s) in ${new Set(results.map((r) => r.file)).size} file(s)`;
    add({ id: pattern.id, summary, fix: pattern.fix }, results, "none");
  }

  // 6. remote-version: the pinned tag against the repository's tags.
  if (options.remote) {
    const results: Omit<Finding, "check">[] = [];
    const url = process.env.ZSUITE_UI_REMOTE ?? manifest.repository;
    const pinned = pinnedTag(deps["@zsuite/ui"]);
    const run = Bun.spawnSync(["git", "ls-remote", "--tags", "--refs", url], { stderr: "pipe" });
    const tags = run.success
      ? [...run.stdout.toString().matchAll(/refs\/tags\/(v\d+\.\d+\.\d+[\w.-]*)/g)]
          .map((m) => m[1] ?? "")
          .sort((a, b) => Bun.semver.order(a.slice(1), b.slice(1)))
      : [];
    const latest = tags.at(-1);
    let summary = `${pinned} is the latest`;
    if (!run.success) results.push({ severity: "warn", message: `Could not list tags at ${url}.` });
    else if (!latest) results.push({ severity: "warn", message: `${url} has no version tags yet.` });
    else if (!pinned) results.push({ severity: "warn", message: `@zsuite/ui is not pinned to a tag; the latest is ${latest}.` });
    else if (!tags.includes(pinned)) results.push({ severity: "fail", message: `${pinned} is not a tag of ${url}.` });
    else if (pinned !== latest) results.push({ severity: "warn", message: `${pinned} is pinned; ${latest} is available.` });
    if (results[0]) summary = results[0].message;
    add({ id: "remote-version", summary }, results, summary);
  }

  const score = checks.reduce((sum, c) => sum + (c.status === "pass" ? 1 : c.status === "warn" ? 0.5 : 0), 0);
  return {
    app,
    appDir,
    webDir: rel(webDir),
    rules: manifest.version,
    coverage: Math.round((100 * score) / checks.length),
    checks,
    findings,
  };
}

const LIMIT = 10;

export function formatText(result: AuditResult): string {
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

Checks that an app applies the zsuite theme. Exits 1 when any check fails.`;

function main(argv: string[]): number {
  const [command, ...rest] = argv;
  if (command !== "audit") {
    console.log(USAGE);
    return command === "--help" || command === "-h" ? 0 : 2;
  }
  let appDir = ".";
  let app: string | undefined;
  let json = false;
  let remote = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--json") json = true;
    else if (arg === "--remote") remote = true;
    else if (arg === "--app") app = rest[++i];
    else if (arg?.startsWith("--app=")) app = arg.slice(6);
    else if (arg && !arg.startsWith("-")) appDir = arg;
    else {
      console.error(`Unknown option ${arg}\n\n${USAGE}`);
      return 2;
    }
  }
  if (app && !(app in manifest.apps)) {
    console.error(`--app must be one of ${Object.keys(manifest.apps).join(", ")}.`);
    return 2;
  }
  let result: AuditResult;
  try {
    result = audit(resolve(appDir), { app, remote });
  } catch (error) {
    console.error((error as Error).message);
    return 2;
  }
  console.log(json ? JSON.stringify(result, null, 2) : formatText(result));
  return result.checks.some((c) => c.status === "fail") ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
