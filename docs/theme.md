# Application theme

The theme separates raw palette shades from purpose-based colors. Light and dark
modes expose the same semantic roles for surfaces, text, actions, navigation,
feedback, tables, and scoring. Components use these roles to stay consistent.

## Structure

The four layers follow the GSO analytics dashboard's theme organization:

| File in `app/theme` | Responsibility                                         |
| ------------------- | ------------------------------------------------------ |
| `palette.css`       | Raw color values; edit here to tune individual shades. |
| `semantic.css`      | Purpose-based roles in light and dark modes.           |
| `framework.css`     | shadcn aliases and Tailwind color utilities.           |
| `foundations.css`   | Spacing, radius, font size, focus, and effect scales.  |

`app/globals.css` imports these layers once. The current `next-themes` provider
uses `defaultTheme="light"` and `forcedTheme="light"`. Dark roles remain available
for future use; remove `forcedTheme` to allow stored or system preferences.

## Choosing a color

Use semantic variables in CSS Modules. Avoid palette names and literal colors in
feature styles. The `--wykko-` prefix distinguishes application roles from shadcn
and Tailwind aliases.

| Purpose                                           | Token family                                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Page, card, popover, subdued sections             | `--wykko-surface-{canvas,card,popover,subtle}`                                                                                         |
| Main, secondary, muted, disabled text and links   | `--wykko-text-{primary,secondary,muted,disabled,link}`                                                                                 |
| Decorative dividers or stronger outlines          | `--wykko-border-{default,strong}`                                                                                                      |
| Primary, secondary, destructive, disabled actions | `--wykko-action-{primary,secondary,danger,disabled}-{background,foreground}`, `--wykko-action-disabled-border`                         |
| Enabled action hover colors                       | `--wykko-action-{primary,secondary,danger}-hover`                                                                                      |
| Outline and ghost button edges and hover          | `--wykko-action-outline-{border,hover-border}`, `--wykko-action-quiet-hover`                                                           |
| Inputs and keyboard focus                         | `--wykko-control-{background,border,focus-ring}`                                                                                       |
| Navigation                                        | `--wykko-nav-{background,foreground,hover-background,active-background,active-foreground,indicator,strip-background,strip-hover}`      |
| Initials badges and highlighted summaries         | `--wykko-brand-subtle`, `--wykko-brand-subtle-foreground`                                                                              |
| Success, warning, error, information              | `--wykko-status-{success,warning,error,info}-{background,foreground,border}`                                                           |
| Tables                                            | `--wykko-table-{header-background,row-alternate,row-hover,divider}`                                                                    |
| Score presentation                                | `--wykko-score-{pending,recorded,posted}-{background,foreground,border}`                                                               |
| Placement badges                                  | `--wykko-result-{first,second,third,fourth}-{background,foreground}`, `--wykko-result-first-{emphasis,on-emphasis}` (solid gold badge) |
| Charts                                            | `--wykko-chart-{1,2,3,4,5}`                                                                                                            |

```css
.panel {
  background: var(--wykko-surface-card);
  color: var(--wykko-text-primary);
  border: 1px solid var(--wykko-border-default);
}

.posted {
  background: var(--wykko-score-posted-background);
  color: var(--wykko-score-posted-foreground);
  border: 1px solid var(--wykko-score-posted-border);
}
```

Tailwind users can use existing utilities such as `bg-card text-card-foreground`,
`bg-primary text-primary-foreground hover:bg-primary-hover`, and
`bg-warning text-warning-foreground border-warning-border`. CSS Modules and
utilities resolve to the same semantic roles.

Account avatars in the header use `--wykko-avatar-{background,foreground}`.

## States and accessibility

Keep paired backgrounds and foregrounds together. Table headers have a separate
`--wykko-table-header-foreground` for their teal background. Row text uses
`--wykko-table-row-foreground`, with `--wykko-table-row-background` for ordinary
rows. Use `control-border` for input
outlines; `border-default` is a decorative divider and may have lower contrast.
Use a visible focus ring in addition to hover styling.

Buttons step down in emphasis: default is a filled indigo action, secondary a
tonal indigo fill with no border, outline a neutral edge on the surrounding
surface, and ghost bare muted text. Secondary stays chromatic so it never looks
like the grey disabled state. Outline borders are lighter than form-control
borders so buttons are not mistaken for fields; the label identifies the button
and the edge firms up on hover. Disabled actions use their
own background and foreground rather than fading enabled text.

Success is green, warning amber, error rose, information indigo, and inactive gray.
Scoring aliases
offer consistent presentation for pending, recorded, and posted scores; they do
not define workflow transitions or permissions. Placements use gold, neutral
silver, bronze, and indigo. Always show status and placement text as well as color.
Charts also need labels or patterns; their colors alone do not identify data.

The logo has no backing. `components/Logo` renders `ring-ready.svg` in light
mode and `ring-ready-dark.svg` (white wordmark, lighter belt) in dark mode. Photo
backgrounds, overlays, and text have separate roles from application surfaces.

`tests/unit/app/theme.test.ts` checks alias resolution and text contrast of at least 4.5:1
for the defined pairs in both modes, plus control border/focus contrast of at
least 3:1 against their intended surfaces. These checks cover token pairs, not
every possible arrangement of colors in a screen.

When extending the theme, add raw shades to the palette, add the purpose-based
role in **both** modes, and add framework aliases only when a utility is useful.
Declare derived aliases on both `:root` and `.dark` so they resolve against the
active mode.

## Writing CSS Modules

Each component has one module named after it (`EventDetails.module.css` next to
`EventDetails.tsx`). Do not import another route's module.

### Scales

Use the `foundations.css` tokens instead of literal sizes:

| Scale      | Tokens                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------- |
| Spacing    | `--wykko-space-{1,2,3,4,5,6,8}`: 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2rem                            |
| Radius     | `--wykko-radius-{sm,md,lg,xl,full}`: controls, cards and rows, large cards, hero cards, circles |
| Font size  | `--wykko-font-{2xs,xs,sm,md,base,lg,xl,2xl,3xl}`: 11 to 32px                                    |
| Focus ring | `outline: var(--wykko-focus-outline)`                                                           |

Write sizes in `rem`; only `1px` borders and outline widths use `px`. Use font
weights 400, 600, and 700. Media queries cannot read custom properties, so use
these breakpoints: `480px`, `640px`, `768px`, and `1024px`.

### Shared patterns

`components/ui/patterns.module.css` holds the repeated building blocks: `card`,
`rowList` and `row`, `eyebrow`, `hint`, `accentSubtitle`, `wrappingBadge`,
`buttonPair`, `actionRow`, and `chevron`. Compose one and add only the
properties it does not set:

```css
.panel {
  composes: card from "@/components/ui/patterns.module.css";
  display: grid;
  gap: var(--wykko-space-4);
}
```

Do not override a property the composed class sets. Both rules have the same
specificity, so the winner depends on stylesheet order. When you need a
different value, write the rule out or use a more specific selector, such as
`.heading .eyebrow`.

### Overriding components

Change a component through its props first (Button `variant` and `size`), not
by restyling its internals from a page. A component whose default a consumer
may replace declares that default with `:where()`, which has zero specificity
(for example the Input height and the space below PageContentHeader). Avoid
`!important`.

### File layout

Write base rules in DOM order, then states and variants, then `@container` and
`@media` blocks at the end of the file. Leave one blank line between rules.
Add short section comments only in long files. Use `width` and `height` for
sizes, and logical properties for one-sided spacing (`margin-block-start`,
`padding-inline`).

## Feedback in context

Place feedback beside the affected section, dialog action, or field. Use a
one-line confirmation such as “Ring added.” Ordinary successes clear after five
seconds. Keep actionable notices and details the user needs to retain visible.

Use a tinted notice with a decorative icon for errors, warnings, information,
and successes. Name the operation that failed. Offer “Try again” when the
control retries that operation. If a refresh fails, keep available data on
screen and describe the refresh failure. Place buttons outside the live region.

Use muted text for loading, saving, empty collections, and searches without
matches. Describe the actual state (“Loading competitors…” or “No competitors
match your search.”). Show an empty collection after a successful load.
Put validation beside its input and associate the message with aria-describedby.

Use sentence-case badges for persistent workflow states. Use the same event
label on lists and detail screens, and reserve live announcements for changes
that need attention.
