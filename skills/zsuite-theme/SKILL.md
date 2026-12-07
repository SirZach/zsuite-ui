---
name: zsuite-theme
description: Apply, audit and update the zsuite Cut theme (@zsuite/ui on @ui-sdk) in the zsuite apps, znab, zbay (the ebay repo) and subplanz. Use this whenever the user mentions zsuite, the Cut theme or @zsuite/ui, wants to theme, restyle or check one of these apps, asks whether the theme is applied, or talks about data-density, chamfers, cut corners or hatching. Also use it when building or reviewing UI in znab, zbay or subplanz, even if the theme is not named.
argument-hint: "[status|apply|audit|update] [app-dir]"
---

# zsuite theme

The zsuite apps share one theme, the Cut, shipped as `@zsuite/ui` from github.com/SirZach/zsuite-ui
and pinned per app to a git tag. This skill installs it, audits how fully an app uses it, and moves
an app to a newer tag. Read `references/cut.md` before judging or writing UI.

`$ARGUMENTS` picks the mode, `status` (default), `apply`, `audit` or `update`, then an optional app
dir (default: the current repo).

## Ground rules

- Follow the app repo's CLAUDE.md and conventions.
- Branch before changing anything, and run the app's tests and lint first; stop and report if they
  fail.
- Never commit or push unless the user asks.

## Run the audit CLI

Never run it through `bunx`: that can fetch an unrelated npm package named `zsuite-ui`. Use the
first file that exists:

1. Installed: `node_modules/@zsuite/ui/bin/zsuite-ui.ts`, looking in the web package dir and then
   each parent up to the repo root (monorepos hoist it).
2. Not installed: this skill's copy, `${CLAUDE_SKILL_DIR}/../../bin/zsuite-ui.ts`. It reads only its
   own manifest and icons.
3. Neither: ask the user before shallow cloning the latest tag into the scratchpad to run it.

Run `bun <path> audit <appDir> --json`, plus `--app <id>` if the names are ambiguous and `--remote`
when online. `bun <path> --help` describes how it finds the web app, the JSON shape and the exit
codes.

## status

Not installed: say so, give the coverage and the three biggest gaps, and offer `apply`.
Installed: run `audit`.

## apply

Only when `@zsuite/ui` is not installed. The goal is the theme wired in and the old theme gone, with
the app still green; moving components over comes after, driven by the audit.

1. Branch, for example `task/apply-zsuite-theme`.
2. Latest tag: the highest `vX.Y.Z` from
   `git ls-remote --tags --refs -- https://github.com/SirZach/zsuite-ui`.
3. In the web package dir: `bun add github:SirZach/zsuite-ui#<tag>`, then
   `bun add --exact` each `@ui-sdk/*` package at the version in
   `node_modules/@zsuite/ui/package.json` `peerDependencies`.
4. CSS, root attributes and icon links: follow the installed `node_modules/@zsuite/ui/README.md`.
   Put the imports at the top of the stylesheet that imports `tailwindcss`. Set `data-density` from
   `manifest.json` `apps.<app>.density`. Remove any `class="dark"` switch; leave
   `data-color-scheme` off to follow the OS, or wire `createColorScheme` if the app has a toggle. An
   app that was dark only: ask whether to keep `data-color-scheme="dark"`.
5. Icons, from `node_modules/@zsuite/ui/assets/icons/` (listed per app in `manifest.json`):
   - `<app>.svg` to `public/favicon.svg`, and `<app>-32.png` to `public/favicon-32.png` as the PNG
     fallback (`<link rel="icon" type="image/png" sizes="32x32">`).
   - `<app>-180.png` to `public/apple-touch-icon.png`.
   - A PWA (znab: `VitePWA` in vite.config) lists `<app>-192.png` and `<app>-512.png`, plus
     `znab-maskable-512.png` with `purpose: "maskable"`, and takes `theme_color` and
     `background_color` from `manifest.json` `themeColor`.
   - `<app>-touch.svg` is the source of the PNGs: render any other size from it.
   - Delete old icon files only when nothing else links them.
6. Old tokens: remove only what the theme replaces, and remap uses by role, not by name.
   - shadcn blocks (`:root` and `.dark` hsl triplets, `hsl(var(--x))`): delete them;
     `@zsuite/ui/tailwind.css` keeps `bg-background`, `bg-card`, `text-primary` and similar working.
     Move extras (status and chart colors) to the `--zs-*` tokens in `references/cut.md`.
   - An app `@theme` color block (zbay): write a table of old name, role and new class, show it to
     the user before the bulk replace, fix every use, then delete the block. Trap: zbay's
     `text-muted` is grey text, but the theme's `muted` is a background, so it becomes
     `text-muted-foreground`.
7. Verify: the audit's `dependency`, `css-imports`, `root-attributes`, `favicon` and legacy token
   checks pass, and the app's tests, lint, typecheck and build pass. List what is left (palette
   classes, `rounded-*`, legacy UI imports) as the migration backlog; do not clear it inside apply.

## audit

1. Run the CLI with `--json` (and `--remote` when online).
2. Report the app, the pinned tag against the latest, the coverage, and each check's status and
   summary. For each failing or warning check, list up to ten findings as `file:line` with the
   match, then the check's `fix`.
3. Judgment pass: read the main screens and the components they use against the review checklist
   in `references/cut.md`, citing `file:line`. The CLI cannot see intent.
4. Offer a runtime check: in a browser, `--ui-primary` on `document.documentElement` is the orange
   and the body font is Barlow.
5. End with a fix list: theme wiring, then accessibility, then consistency, then component
   migration by module count. Ask before fixing; fix in small batches, rerunning tests, lint and the
   audit after each.

## update

1. Pinned tag from package.json, latest from `git ls-remote`. Equal: say so and stop.
2. Copy the installed `manifest.json`, `tokens.json` and `package.json` to the scratchpad, then
   `bun add github:SirZach/zsuite-ui#<latest>` and re-pin `@ui-sdk/*` exactly at the new
   `peerDependencies`.
3. Diff old against new and report what changed: import order, root attributes, icons, forbidden
   patterns, token values. Apply any wiring the new README asks for.
4. Rerun the audit and the app's tests, lint and build; report coverage before and after.
