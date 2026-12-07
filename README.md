# @zsuite/ui

The zsuite theme for znab, zbay and subplanz: the Cut tokens, styles for the headless
[@ui-sdk](https://www.npmjs.com/package/@ui-sdk/core) components, a Tailwind v4 bridge, five
React parts and an audit command. It ships CSS and TypeScript source, with no build step.

## Install

```sh
bun add github:SirZach/zsuite-ui#v0.1.0
bun add --exact @ui-sdk/core@0.1.0-beta.24 @ui-sdk/react@0.1.0-beta.24
```

## CSS

In the app's main stylesheet, in this order:

```css
@import "@ui-sdk/core/layer.css";
@import "tailwindcss";
@import "@ui-sdk/core/web.css" layer(components);
@import "@zsuite/ui/theme.css";
@import "@zsuite/ui/tailwind.css";
```

Layer order, lowest first: `ui-sdk`, Tailwind `theme` and `base`, `components.ui-sdk` (web.css),
`components` (zsuite), `utilities`. zsuite beats web.css and Tailwind utilities beat zsuite.
`theme.css` puts itself in `components`; `tailwind.css` must stay outside any layer.
Without Tailwind, leave out the `tailwindcss` and `tailwind.css` lines.

## Root attributes

```html
<html lang="en" data-density="compact" data-color-scheme="system">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <meta name="theme-color" content="#eef1f5" media="(prefers-color-scheme: light)" />
  <meta name="theme-color" content="#020817" media="(prefers-color-scheme: dark)" />
```

- `data-density`: `compact` for znab, `comfortable` for zbay and subplanz. Any element can switch it.
- `data-color-scheme`: `system`, `light` or `dark`, written by `createColorScheme` from
  `@ui-sdk/core`. Tailwind's `dark:` variant follows it.
- Icons: copy `node_modules/@zsuite/ui/assets/icons/<app>.svg` to `public/favicon.svg` and
  `<app>-180.png` to `public/apple-touch-icon.png`. PWA sizes 192 and 512 (and
  `znab-maskable-512.png`) are there too; `manifest.json` lists them per app.

## React

```tsx
import { AppShell, Badge, Money, StatTile, Wordmark } from "@zsuite/ui/react";

<AppShell
  app="zbay"
  apps={[{ name: "znab", href: "/znab" }, { name: "zbay", href: "/" }]}
  nav={<a data-slot="zs-nav-item" href="/" aria-current="page">Drafts</a>}
>
  <StatTile label="Drafts" value="14" delta="5 ready to list" trend="up" accent />
  <Badge tone="warning">Needs photos</Badge>
  <Money value={-62.48} currency="USD" state="overspent" />
</AppShell>;
```

Everything else comes from `@ui-sdk/react`, styled by the theme. Router links can take
`data-slot="zs-nav-item"` directly.

## The Cut

- Corners are cut at 45 degrees (top left, bottom right), never rounded. Fields, table cells and
  the shell frame stay square. Put `cut-sm`, `cut-md` or `cut-lg` on anything else you want cut.
- One accent, orange `#f97316`: one solid button per view, checked controls, the bevel on the
  current item, focus rings. Orange fills carry dark text.
- Hatching means money that is not real yet, nothing else: `data-hatch="pending | unfunded | overspent"`
  or `<Money state>`.
- Barlow Condensed uppercase for display text, Barlow for running text, tabular figures. Write
  names and labels in lowercase or sentence case; CSS uppercases them.
- Status colors always come with a word. Charts use `zs-chart-1` to `zs-chart-5` in order; light
  slots 1, 3 and 5 are under 3:1, so label series directly.
- Colors come from the theme only: `bg-surface`, `text-muted-foreground`, `var(--zs-*)`. No
  Tailwind palette, arbitrary colors or `rounded-*`.

## Audit

```sh
bunx zsuite-ui audit [appDir] [--app znab|zbay|subplanz] [--json] [--remote]
```

Before the package is installed, run `bun path/to/zsuite-ui/bin/zsuite-ui.ts audit <appDir>`.
Checks: `dependency`, `css-imports`, `root-attributes`, `favicon`, one per forbidden pattern in
`manifest.json`, and `remote-version` with `--remote`. It prints a pass, warn and fail table, a
coverage score and findings with file and line, and exits 1 when any check fails.

## Claude Code skill

`skills/zsuite-theme` knows the Cut and can apply, audit and update the theme in an app:
`/zsuite-theme [status|apply|audit|update] [app-dir]`. This repo is also a plugin marketplace.

```sh
# Install on any machine (invoked as /zsuite-theme or /zsuite:zsuite-theme)
claude plugin install zsuite --marketplace SirZach/zsuite-ui

# Or link a local clone as a personal skill
ln -s "$PWD/skills/zsuite-theme" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/zsuite-theme"
```

## Versioning

Releases are git tags (`v0.1.0`). Apps pin a tag in the dependency and move by changing it;
`audit --remote` reports a newer tag. To release, bump `version` in `package.json` and
`manifest.json`, then tag. `@ui-sdk` versions are pinned exactly and change only in a release.

## Development

```sh
bun install
bun run build:tokens   # after editing tokens.json
bun run check          # typecheck, lint, tests
```
