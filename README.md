# @zsuite/ui

The zsuite theme for znab, zbay and subplanz: the Cut tokens, styles for the headless
[@ui-sdk](https://www.npmjs.com/package/@ui-sdk/core) components, a Tailwind v4 bridge, five
React parts and an audit command. It ships CSS and TypeScript source, with no build step.

## Install

```sh
bun add github:SirZach/zsuite-ui#v0.1.2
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
  `<app>-180.png` to `public/apple-touch-icon.png`. The 32px PNG fallback, PWA sizes and
  `<app>-touch.svg` source are there too; `manifest.json` lists them per app.

## React

```tsx
import { AppShell, Badge, Money, StatTile, Wordmark } from "@zsuite/ui/react";

<AppShell
  app="zbay"
  apps={[{ name: "znab", href: "/znab" }, { name: "zbay", href: "/" }]}
  header={<a href="/stores">All stores</a>}
  nav={<a data-slot="zs-nav-item" href="/" aria-current="page">Drafts</a>}
  footer={<button type="button" data-slot="button" data-variant="ghost">Sign out</button>}
>
  <StatTile label="Drafts" value="14" delta="5 ready to list" trend="up" accent />
  <Badge tone="warning">Needs photos</Badge>
  <Money value={-62.48} currency="USD" state="overspent" />
</AppShell>;
```

Everything else comes from `@ui-sdk/react`, styled by the theme. Router links can take
`data-slot="zs-nav-item"` directly.

AppShell fills the viewport: the sidebar scrolls on its own and `zs-shell-main` is the page's
scroll container, so sticky headers stick inside it and code that scrolls the page scrolls that
element, not `window`. `header` sits under the brand, `footer` is pinned to the bottom. Below 48rem
a top bar with a Menu button replaces the sidebar and opens its content in a drawer from the start
edge; a click on a `zs-nav-item` closes it. Pass `navOpen` and `onNavOpenChange` to control it.

The sidebar is 16rem wide, 18rem in compact (rem follows the density's font size); set
`--zs-shell-sidebar-width` to change it. From 48rem a toggle in the brand row minimizes it to a rail
(`--zs-shell-rail-width`) and sets `data-collapsed` on `zs-shell`. It is uncontrolled unless you pass
`collapsed` and `onCollapsedChange`; `defaultCollapsed` sets the start, e.g.
`defaultCollapsed={matchMedia("(width < 64rem)").matches}` for tablets. Saving the choice is up to the
app. The rail shows the brand's Z and each nav item's leading icon, with its text kept as the
accessible name, so give every item an icon. In the nav only direct `zs-nav-item` children and
elements marked `data-rail` stay; groups, labels, the switcher, header and footer hide.

## The Cut

Corners cut at 45 degrees, one orange accent, hatching only for money that is not real yet, Barlow
type, two densities. The rules and the review checklist are in
[skills/zsuite-theme/references/cut.md](skills/zsuite-theme/references/cut.md). Cut any element with
`data-cut="sm | md | lg"` and hatch money with `data-hatch="pending | unfunded | overspent"` or
`<Money state>`.

## Audit

```sh
bun node_modules/@zsuite/ui/bin/zsuite-ui.ts audit [appDir] [--app znab|zbay|subplanz] [--json] [--remote]
```

Run the file directly (from a clone before installing), not through `bunx`, which could fetch an
unrelated npm package. Checks: `dependency`, `css-imports`, `root-attributes`, `favicon`, one per
forbidden pattern in `manifest.json`, and `remote-version` with `--remote`. It prints a pass, warn
and fail table, a coverage score and findings with file and line, and exits 1 when any check fails.
`--help` covers web app discovery, the JSON shape and exit codes.

## Claude Code skill

`skills/zsuite-theme` applies, audits and updates the theme in an app:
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
`.claude-plugin/plugin.json`, then tag. `@ui-sdk` versions are pinned exactly and change only in a release.

## Development

```sh
bun install
bun run build:tokens   # after editing tokens.json
bun run check          # typecheck, lint, tests
```
