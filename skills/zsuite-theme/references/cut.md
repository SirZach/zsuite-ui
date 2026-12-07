# The Cut

These are the zsuite rules in short form. The installed package is the source of truth for exact
values: `node_modules/@zsuite/ui/README.md`, `manifest.json`, `tokens.json` and `css/tokens.css`. The
values below are from v0.1.0 and are given for orientation only.

## Shape

- Corners are cut at 45 degrees, top left and bottom right, taken from the Z's diagonal. Nothing
  is rounded.
- Cut: buttons, cards, badges, tabs and dialogs. The theme cuts these automatically.
- Square: fields, table cells, grid rows and the shell frame.
- Sizes: `--zs-cut-xs` 3px, `sm` 5px, `md` 8px, `lg` 14px. The role tokens `--zs-cut-chip`,
  `-control` and `-container` follow the density: sm, md and lg in comfortable, xs, sm and md in
  compact.
- Any other element: `data-cut="xs | sm | md | lg | chip | control | container"`. Set `--zs-edge`
  (for example to `var(--ui-border)`) to give it a hairline edge.
- Bevel: a 3px orange line inside the top-left cut of the current item (active nav item, selected
  tab, one headline card), plus the notch on a selected table row.
- Focus: a 2px ring that follows the cut. It uses `corner-shape: bevel` where the browser supports
  it, and otherwise a `clip-path` with the ring drawn on `::before`. Do not add rings of your own to
  cut elements.

## Color

- One accent, orange `#f97316` (`--ui-primary`, `bg-primary`), with dark text `#020817`
  (`text-primary-foreground`). Use it for the one solid action per view, checked controls, the
  bevel and focus. Do not use it for decoration.
- Orange as text: `text-accent-text` (`--zs-accent-text`), darker in light mode so it passes 4.5:1.
- Grounds: `bg-canvas` behind everything, `bg-surface` for panels and cards, `bg-sidebar`. Text:
  `text-foreground` and `text-muted-foreground`. Lines: `border-border`.
- Status: `success`, `info` and `danger` each have a text color plus `-soft` and
  `-soft-foreground`. Warning is a yellow fill (`bg-warning text-warning-foreground`) or
  `text-warning-text`. Warning is never orange, so it cannot be confused with the accent. Every
  status carries a word or an icon, never color alone.
- Both schemes come from `light-dark()`. `data-color-scheme` (`system`, `light` or `dark`, written by
  @ui-sdk `createColorScheme`) picks the scheme, and Tailwind's `dark:` variant follows it.
- Charts: `--zs-chart-1` to `--zs-chart-5`, always in that order. In light mode slots 1, 3 and 5 are
  under 3:1 against the ground, so label series directly or offer a table view.
- Never in app code: Tailwind palette classes, arbitrary colors, hex, rgb or hsl literals.

## Hatching

- Diagonal stripes mean money that is not real yet, and nothing else: `pending`, `unfunded` or
  `overspent`.
- Use `data-hatch="pending | unfunded | overspent"` or `<Money state="...">`.
- The hatch is kept low contrast so text on it still passes 4.5:1. Do not hatch grey group rows,
  and do not use it for emphasis or empty states.

## Type

- Barlow Condensed for display text (titles, big numbers, labels). CSS uppercases it.
- Barlow for running text and table figures, with tabular numerals. Both fonts are self hosted by
  `theme.css`.
- Write words in sentence case. Product names are always lowercase in source: zsuite, znab, zbay,
  subplanz.
- Money is right aligned in tabular figures: `<Money>` or `tabular-nums`.

## Density

- `data-density="compact"` for znab (24px controls, 13px text, 28px rows).
- `data-density="comfortable"` for zbay and subplanz (36px controls, 14px text, 44px rows).
- It drives `--ui-spacing`, `--ui-font-size`, row height and cut sizes. Any element can switch it,
  so a dense table in a comfortable app sets the attribute locally instead of tuning spacing by
  hand.

## Components

- Use `@ui-sdk/react` components directly, styled through their `data-slot` attributes. Variants
  are attributes: `data-variant="solid"` (the primary action), `"ghost"` or `"destructive"`. Do not
  wrap them.
- The @zsuite/ui React parts are `AppShell`, `Badge` (`tone` is neutral, accent, success, warning,
  danger or info; status tones carry an icon), `Money`, `StatTile` and `Wordmark`.
- Nav links take `data-slot="zs-nav-item"`, plus `aria-current="page"` on the current one.
- Native tables take `data-slot="zs-table"`.

## CSS wiring

The import order and the layers it sets up are in the package README (`node_modules/@zsuite/ui/README.md`,
section CSS). Follow it exactly: zsuite must beat @ui-sdk's web.css, and Tailwind utilities must beat
zsuite.

## Review checklist

Read the main screens (znab: budget grid, register, reports; zbay: dashboard, draft editor, phone
upload) and the components they use, citing `file:line`:

- Hatching only on money that is not real yet (pending, unfunded, overspent), never as decoration or
  emphasis.
- Warning is never orange and always carries an icon or a word.
- Orange only on the one solid action per view, checked controls, the bevel on the current item and
  focus.
- Cuts on buttons, cards, badges, tabs and dialogs; none on fields, table cells, grid rows or the
  shell frame.
- Uppercase comes from CSS, never typed into source; product names are lowercase in source.
- Money uses tabular figures (`Money` or `tabular-nums`), right aligned.
- `data-density` fits the app, and a dense region in a comfortable app switches the attribute
  locally instead of hand-tuning spacing.
- Focus stays visible and follows the cut: no `outline-none` without a replacement, and no custom
  ring on an element the cut clips.
