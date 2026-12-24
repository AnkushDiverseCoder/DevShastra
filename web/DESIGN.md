# DevShastra design system

The look is modelled on calm finance and scheduling dashboards: a lavender canvas, one white rounded
app frame, grey header bands, pill navigation, big two-tone numbers and rounded table rows. This file
explains the rules, so new pages stay consistent.

## Where things live

| Path | What it holds |
| --- | --- |
| `src/styles/tokens.css` | Every colour, radius, shadow and timing, for light and dark mode |
| `src/styles/base.css` | Body, the app frame, the container, focus rings |
| `src/styles/motion.css` | Keyframes, `.reveal`, `.stagger`, `.shine`, reduced-motion rules |
| `src/styles/ui.css` | Kit classes: buttons, inputs, badges, cards, stats, meter, segment bar, tables, tabs, tooltips |
| `src/styles/shell.css` | Header, pill nav, page header, footer |
| `src/styles/pages.css` | Home dashboard, section cards, topic rows, topic layout, project cards |
| `src/styles/content.css` | Lesson prose, code blocks, callouts, diagrams, questions, cheat sheets |
| `src/styles/admin.css` | Admin console (sidebar layout) |
| `src/components/ui/` | React components for the kit. Import them from `@/components/ui` |

Pages use these class names and components. Avoid one-off colours in Tailwind classes; use a token.

## Traits taken from the references

1. **Canvas and frame.** A soft lavender page background holds a single white frame with a 32px
   radius and a faint ring. Everything sits inside the frame.
2. **Bands.** The top bar, the stats strip and the footer are grey bands (`--band`) without borders.
   They separate zones without boxes.
3. **Pill navigation.** Nav items are pills with an icon. The active pill is filled lavender
   (`--primary-3`) with violet text. No underlines in the main nav.
4. **Big titles, underline sub-tabs.** Page titles are large (clamp 2.1–3rem, weight 650, tight
   tracking). Directly below sit underline tabs with small counts.
5. **Two-tone numbers.** A stat shows its main figure in `--fg` and the rest (" / 50", " min") in
   `--faint`. Trends are green with an arrow.
6. **Tick meters, not bars.** Progress is a row of thin rounded ticks. Filled ticks are green (or
   violet); empty ticks are grey. Ticks grow in one after another.
7. **Segment bars with leaders.** Parts of a whole are rounded blocks of decreasing violet, with a
   dashed leader line up to a label and value. The last part can be hatched.
8. **Rounded table rows.** Tables have no grid lines. Each row is a rounded grey band with 8px gaps
   between rows. Headers are small and muted.
9. **Status pills with a dot.** "Completed", "Reading", "Live" use a tinted pill with a coloured dot;
   the live dot pulses.
10. **Tinted icon tiles.** Icons sit in small rounded squares tinted by tone (violet, green, amber,
    rose, sky). Alert rows pair a tile with a title, detail and a "View" link.
11. **Black pill for the main action.** One primary action per view uses the dark contrast pill
    (`btn-dark`). Secondary actions are white with a border.
12. **Dark tooltips.** Tooltips are dark ink bubbles with coloured bars per row.
13. **Sidebar active state (admin).** The active sidebar item is a white pill with its icon in a
    black tile.
14. **Round corners everywhere.** Radii: 8, 10, 14, 18, 24, 32px (`--r-xs` to `--r-2xl`). Buttons
    and pills are fully round.

## Colour

Brand is violet. Signals: green for done and growth, amber for in progress, orange and rose for
warnings and errors, sky for comparisons.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--canvas-1` | `#dcd5f6` | `#0c0b11` | Page background |
| `--frame` / `--bg` | `#ffffff` | `#14131a` | App frame, cards |
| `--band` | `#f6f6f8` | `#191820` | Header, stats strip, row bands |
| `--fg` | `#18171f` | light | Text |
| `--muted` / `--faint` | `#6f6c7c` / `#aeabbb` | adjusted | Secondary text, two-tone numbers |
| `--primary` | `#6e56d6` | `#a796f8` | Links, active states |
| `--primary-3` | `#e6e1fb` | `#2c2552` | Active pill fill |
| `--green` | `#1f9a55` | adjusted | Done, trends, meter ticks |
| `--primary-ink`, `--green-ink`, `--amber-ink`, `--rose-ink`, `--sky-ink`, `--orange-ink` | darker shades | the base colour | **Text** in these colours, alone or on their `-soft` / `-3` tints. They pass 4.5:1; the base colours do not for small text |
| `--code-comment` | `#8b949e` | same | Code comments (replaces Shiki's low-contrast grey) |
| `--code-text`, `--code-keyword`, `--code-string`, `--code-number`, `--code-function`, `--code-type` | github-dark palette | same | Code editor syntax colours, matching Shiki's code blocks (code-bg is dark in both themes) |
| `--code-active-line`, `--code-selection` | translucent white / violet | same | Code editor active line and selection |
| `--contrast` | `#18171f` | light | Black pill, brand mark |

Dark mode is derived from light: the same roles, with surfaces stepped up from near-black and
violet lifted for contrast. Code blocks stay dark in both modes.

## Type

- Text: **Onest** (`--font-sans`), 15.5px base, weights 400–700.
- Code: **JetBrains Mono** (`--font-mono`). Ligatures are off, so `!=` and `<=` look the way they are typed.
- Numbers in stats are large (2–2.6rem) and tightly tracked.

## Text under titles

Keep it to a minimum. A page title gets **no description** when the title says enough (Projects, Library, Search). Otherwise one short sentence: a rule the reader needs ("An arrow from A to B means: read A first.") or the first sentence of the content's own summary (`firstSentence()` in `src/lib/text.ts`). Details belong in the page body, not under the title.

## Motion

Subtle and short. Durations: 140ms (hover), 260ms (state), 520ms (entry).

- `.reveal`: fade up on load; set `--i` for a stagger.
- `.stagger`: children fade up one after another.
- `.shine`: a light sweep across a card on hover.
- Meters grow tick by tick; segment bars grow from the left; underline tabs scale in.
- `prefers-reduced-motion` turns all animation and transitions off. Do not use a tiny duration
  instead of `none`: it breaks Mermaid's layout measurements.

## Components (`@/components/ui`)

`Button`, `ButtonLink`, `IconButton`, `IconLink`, `Card`, `CardHeader`, `Badge`, `LevelBadge`,
`StatusPill`, `IconTile`, `StatStrip`, `Stat`, `Meter`, `SegmentBar`, `Table`, `Tooltip`, `Legend`,
`AlertRow`, `PageHeader`, `UnderlineTabs`, `EmptyState`.

A typical page: `PageHeader` (breadcrumb eyebrow, title, lead, one dark action, underline tabs),
then a `StatStrip`, then the body inside `container-ds page-body`.
