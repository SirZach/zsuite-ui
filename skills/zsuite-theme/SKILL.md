---
name: zsuite-theme
description: Apply, audit and update the zsuite Cut theme (@zsuite/ui on @ui-sdk) in the zsuite apps, znab, zbay (the ebay repo) and subplanz. Use this whenever the user mentions zsuite, the Cut theme or @zsuite/ui, wants to theme, restyle or check one of these apps, asks whether the theme is applied, or talks about data-density, chamfers, cut corners or hatching. Also use it when building or reviewing UI in znab, zbay or subplanz, even if the theme is not named.
argument-hint: "[status|apply|audit|update] [app-dir]"
---

# zsuite theme

The zsuite apps share one theme, the Cut. It ships as `@zsuite/ui` from
github.com/SirZach/zsuite-ui, each app pins a git tag, and it styles the headless @ui-sdk
components. This skill installs it into an app, audits how fully an app uses it, and moves an app
to a newer tag. The rules of the Cut are in `references/cut.md`: read it before judging or writing UI.

`$ARGUMENTS` picks the mode: `status` (the default), `apply`, `audit` or `update`, then an optional
app dir (default: the current repo).

## Find the app

- Web package: the app dir itself when it has `index.html` and `package.json`, else `apps/web`, else
  the first `apps/*` or `packages/*` with an `index.html`. The audit CLI uses the same rule.
- App id: `znab` (repo znab), `zbay` (repo ebay, package ebay-lister) or `subplanz`. Ask if the
  names do not settle it.
- Density: znab is `compact`, zbay is `comfortable`. subplanz defaults to `comfortable` in the
  manifest but has no UI yet, so confirm with Zach.
- Installed means `@zsuite/ui` is a dependency in the web package's or the root's package.json.

## Run the audit CLI

The audit is deterministic and ships in the package, so its rules match the tag the app pins. Use
the first of these that works:

1. Installed: from the web package dir, `bunx zsuite-ui audit <appDir> --app <id> --json`. If the
   bin is not linked, `bun node_modules/@zsuite/ui/bin/zsuite-ui.ts audit ...` (try the repo root's
   node_modules too).
2. Not installed: the copy that ships with this skill,
   `bun "${CLAUDE_SKILL_DIR}/../../bin/zsuite-ui.ts" audit <appDir> --app <id> --json`. It needs no
   install: it reads only its own manifest and icons. If that path is missing, shallow clone the
   latest tag into the scratchpad and run `bin/zsuite-ui.ts` from there.

Add `--remote` when online: it compares the pinned tag with the latest tag.

Exit code 0 means no check failed, 1 means at least one failed, 2 means a usage error or no web app
(read stderr). The JSON is:

```
{ app, appDir, webDir, rules, coverage,
  checks:   [{ id, status: "pass" | "warn" | "fail", summary, fix? }],
  findings: [{ check, severity: "warn" | "fail", message, file?, line?, match? }] }
```

`file` is relative to `appDir`; `rules` is the manifest version; `coverage` is a percent where a
pass counts 1 and a warn 0.5. Check ids: `dependency`, `css-imports`, `root-attributes`, `favicon`,
one per forbidden pattern in `manifest.json` (such as `tailwind-palette-class`, `rounded-class`,
`legacy-ui-import`), and `remote-version` with `--remote`.

## status

Not installed: say so, give the coverage and the three biggest gaps from the skill's own CLI, and
offer `apply`. Installed: run `audit`.

## apply

Only when @zsuite/ui is not installed; otherwise use `audit` or `update`. The goal is the theme
wired in and the old theme gone, with the app still green. Moving components over comes after,
driven by the audit.

1. Clean start, per Zach's CLAUDE.md. Run the app's tests and lint, and stop and report if they
   fail. Then branch: `task/apply-zsuite-theme`, or `task/<TICKET>-apply-zsuite-theme` if Zach
   gives a ticket. Never work on main.
2. Latest tag: the highest `vX.Y.Z` from
   `git ls-remote --tags --refs https://github.com/SirZach/zsuite-ui`.
3. In the web package dir: `bun add github:SirZach/zsuite-ui#<tag>`. Read
   `node_modules/@zsuite/ui/manifest.json`, then
   `bun add --exact @ui-sdk/core@<uiSdk.version> @ui-sdk/react@<uiSdk.version>`.
4. Read the installed `node_modules/@zsuite/ui/README.md`. It is the source of truth for the CSS
   snippet, root attributes and icon names, and a newer tag may change them, so follow it over
   memory.
5. CSS: in the stylesheet that imports `tailwindcss`, put the imports at the top in exactly the
   manifest's `cssImports` order. The order sets the cascade layers: zsuite must beat @ui-sdk's
   web.css, and Tailwind utilities must beat zsuite.
6. Root: `<html data-density="<density>">` in index.html. Remove any `class="dark"` switch. Leave
   `data-color-scheme` off to follow the OS, or wire @ui-sdk `createColorScheme` if the app has a
   theme toggle. znab was dark only: ask Zach whether to keep it dark (`data-color-scheme="dark"`)
   or follow the OS.
7. Icons, from `node_modules/@zsuite/ui/assets/icons/` (names per app in `manifest.json`):
   `<app>.svg` to `public/favicon.svg` and `<app>-180.png` to `public/apple-touch-icon.png`, with the
   links and both theme-color metas from the README. For a PWA (znab: `VitePWA` in vite.config),
   point `manifest.icons` at the 192 and 512 PNGs plus `znab-maskable-512.png` with
   `purpose: "maskable"`, and set `theme_color` and `background_color` from `themeColor`. Delete old
   icon files only when nothing else links them.
8. Old tokens: remove only what the theme replaces, and remap their uses by role, not by name. The
   names collide in ways that break contrast without any error.
   - shadcn blocks (`:root` and `.dark` with `--background`, `--primary` and so on as hsl
     triplets, `hsl(var(--x))`): delete them. `@zsuite/ui/tailwind.css` keeps `bg-background`,
     `bg-card`, `text-primary` and similar classes working. Move extras (znab's `--group`,
     `--success`, `--warning`, chart colors) to the `--zs-*` tokens in `references/cut.md`.
   - An app `@theme` color block (zbay: canvas, card, line, ink, muted, accent, accent-dark, ok,
     warn, danger): write a table of old name, its role and the new class, fix every use, then
     delete the block. Example trap: zbay's `text-muted` is a grey text color, but the theme's
     `muted` is a background, so it must become `text-muted-foreground`. Likewise `ink` becomes
     `text-foreground`, `line` becomes `border-border`, orange text becomes `text-accent-text`,
     `ok` becomes `text-success`, and warnings follow the Cut's warning rule.
   - Show Zach the mapping table before the bulk replace.
9. Verify: run the audit. Expect `dependency`, `css-imports`, `root-attributes`, `favicon` and the
   legacy token checks to pass. Then run the app's tests, lint, typecheck and build. What is left
   (palette classes, `rounded-*`, legacy UI imports) is the migration backlog: list it, and do not
   try to clear it inside apply.
10. Do not commit unless Zach asks. When he does: a short subject, then bullets; no mention of AI,
    no Co-Authored-By; `Ref <TICKET>` only when the branch name has a ticket id.

## audit

1. Run the CLI with `--json` (and `--remote` when online).
2. Report the app, the pinned tag against the latest, the coverage, and a table of checks (id,
   status, summary). For each failing or warning check, list its findings grouped by file as
   `file:line` with the match (up to about ten, then a count), followed by the check's `fix`.
3. Judgment pass. The CLI cannot see intent, so read the main screens and the components they use
   (znab: budget grid, register, reports; zbay: dashboard, draft editor, phone upload) against
   `references/cut.md`, citing `file:line`:
   - Hatching only on money that is not real yet (unfunded, pending, overspent), never as
     decoration or emphasis.
   - Warning is never orange and always carries an icon or a word.
   - Orange only on the one solid action per view, checked controls, the bevel on the current
     item, and focus.
   - Cuts on buttons, cards, badges, tabs and dialogs; none on fields, table cells, grid rows or the
     shell frame.
   - Uppercase comes from CSS display styles, never typed into source; product names are lowercase
     in source (zsuite, znab, zbay, subplanz).
   - Money uses tabular figures (`Money` or `tabular-nums`), right aligned.
   - `data-density` fits the app, and a dense region inside a comfortable app switches the
     attribute locally rather than hand-tuning spacing.
   - Focus stays visible and follows the cut: no `outline-none` without a replacement, and no
     custom ring drawn on an element that `clip-path` cuts.
4. Offer a runtime check, and run it only if Zach wants it: start the app and, in a browser, read
   `getComputedStyle(document.documentElement).getPropertyValue("--ui-primary")` (the orange) and
   the body's font family (Barlow).
5. End with a fix list in this order:
   - theme wiring: dependency, imports, root, legacy tokens
   - accessibility: focus, contrast, warning shown as orange
   - consistency: palette classes, `rounded-*`, hardcoded colors
   - component migration: legacy UI imports, by module count

   Ask before fixing. Fix in small batches, run tests and lint after each one, and re-run the audit
   so coverage visibly moves.

## update

1. The pinned tag is in package.json, and the latest comes from `git ls-remote`. If they are equal,
   say so and stop.
2. Copy the installed `manifest.json` and `tokens.json` to the scratchpad. Then
   `bun add github:SirZach/zsuite-ui#<latest>` and `bun add --exact` both @ui-sdk packages at the new
   manifest's `uiSdk.version`.
3. Diff the old and new manifest and tokens, and report what changed: import order, root
   attributes, icons, new or stricter forbidden patterns, token values. Apply any wiring the new
   README asks for.
4. Re-run the audit and the app's tests, lint and build, and report coverage before and after.
   Branch and commit rules are as in apply.

## Writing UI in these apps

When building or reviewing screens, not just auditing them, read `references/cut.md` first. Use
theme classes, @ui-sdk components and the @zsuite/ui React parts. The audit's forbidden patterns in
`manifest.json` list what not to write.
