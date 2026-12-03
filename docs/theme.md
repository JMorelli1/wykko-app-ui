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
| `foundations.css`   | Shared overlays, shadows, and base radius.             |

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
| Primary, secondary, destructive, disabled actions | `--wykko-action-{primary,secondary,danger,disabled}-{background,foreground}`                                                           |
| Enabled action hover colors                       | `--wykko-action-{primary,secondary,danger}-hover`                                                                                      |
| Inputs and keyboard focus                         | `--wykko-control-{background,border,focus-ring}`                                                                                       |
| Navigation                                        | `--wykko-nav-{background,foreground,hover-background,active-background,active-foreground,indicator}`                                   |
| Avatars and highlighted summaries                 | `--wykko-brand-subtle`, `--wykko-brand-subtle-foreground`                                                                              |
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

## States and accessibility

Keep paired backgrounds and foregrounds together. Table headers have a separate
`--wykko-table-header-foreground` for their teal background. Row text uses
`--wykko-table-row-foreground`, with `--wykko-table-row-background` for ordinary
rows. Use `control-border` for input
outlines; `border-default` is a decorative divider and may have lower contrast.
Use a visible focus ring in addition to hover styling. Disabled actions use their
own background and foreground rather than fading enabled text.

Success is green, warning amber, error rose, information indigo, and inactive gray.
Scoring aliases
offer consistent presentation for pending, recorded, and posted scores; they do
not define workflow transitions or permissions. Placements use gold, neutral
silver, bronze, and indigo. Always show status and placement text as well as color.
Charts also need labels or patterns; their colors alone do not identify data.

The existing multicolor logo retains a white backing in either mode. Photo
backgrounds, overlays, and text have separate roles from application surfaces.

`tests/unit/app/theme.test.ts` checks alias resolution and text contrast of at least 4.5:1
for the defined pairs in both modes, plus control border/focus contrast of at
least 3:1 against their intended surfaces. These checks cover token pairs, not
every possible arrangement of colors in a screen.

When extending the theme, add raw shades to the palette, add the purpose-based
role in **both** modes, and add framework aliases only when a utility is useful.
Declare derived aliases on both `:root` and `.dark` so they resolve against the
active mode.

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
