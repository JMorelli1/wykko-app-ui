# Project structure

Use this guide to decide where a file goes. If a case isn't covered, follow the closest example and update this page.

## Routes

```
app/
├── login/                     Public sign-in page
│   └── _components/           LoginForm
└── (protected)/               Requires a session (layout.tsx checks it)
    ├── page.tsx               "/" sends each role to its landing page
    ├── (admin)/               Admin-only; layout.tsx sets SessionBoundary + PageLayout
    │   ├── _components/       Used by several admin routes (TournamentScope)
    │   ├── overview/          Landing page for admins
    │   ├── competitors/
    │   ├── events/
    │   │   ├── _components/   List page + shared by list and detail (EventDialogs)
    │   │   └── [eventId]/
    │   │       └── _components/   Detail page only (EventDetails)
    │   ├── rings/
    │   └── scorekeepers/
    └── (scorekeeper)/         Scorekeeper-only; same layout pattern
        └── myevents/          Landing page for scorekeepers
            ├── _components/   Shared by every myevents page (AssignedTournamentScope)
            └── [eventId]/
                ├── _components/   Scoring page + shared with results (AssignedEventFrame)
                └── results/
                    └── _components/   Results page only
```

`lib/auth/types.ts` `landingPath(role)` holds the landing page for each role.

### Rules for routes

- **Role gating happens only in the group `layout.tsx`.** Pages and components don't check the role again. A route that belongs to one role goes inside that role's group.
- **`page.tsx` stays thin.** It is a server component that exports `metadata`, awaits `params` when it has any, and renders a single client entry component from `_components/`.
- **The entry component is named `<Feature>Workspace`.** It resolves the tournament scope, sets up query boundaries and the fallback header, and then renders the feature's content.
  - Admin routes use `(admin)/_components/TournamentScope`.
  - Scorekeeper routes use `myevents/_components/AssignedTournamentScope`.
  - Both read `?tournamentId` and call `children(id, { closed })`.
- `page.tsx`, `layout.tsx` and `route.ts` are the only files with default exports, because Next.js requires them.

## Components: where does it go?

Ask these questions in order:

1. **Is it a primitive (button, input, dialog, badge)?** Put it in `components/ui/`. These follow the shadcn conventions: lowercase file names and no barrels.
2. **Is it app shell, used by both roles, or generic?** Put it in `components/<Name>/`.
   - _App shell:_ Session, PageLayout, Menu, QueryBoundary, ThemeProvider.
   - _Used by both role groups:_ EventResults, EventSelectionDialog, AddEventCompetitorDialog.
   - _Generic:_ a building block that imports no domain code from `lib/<domain>`, such as DisplayCard, CommonList or Highlight. These go here even if only one route uses them today.
3. **Otherwise it's a domain component.** Put it in the `_components/` folder of the **nearest route folder that all its users share**.
   - Used only by `/rings`: `app/(protected)/(admin)/rings/_components/`
   - Used only by `/events/[eventId]`: `app/(protected)/(admin)/events/[eventId]/_components/`
   - Used by `/events` and `/events/[eventId]`: `app/(protected)/(admin)/events/_components/`
   - Used by several admin routes: `app/(protected)/(admin)/_components/`
   - Later needed by the other role as well: move it to `components/<Name>/`

A route may import from its own `_components/` and from any **ancestor's** `_components/` (for example, `results` imports from `[eventId]/_components`). It must never import from a sibling's or a child's. If you need to, the component belongs higher up.

Each page has its own `<Feature>Workspace`. Don't share one workspace across pages by switching on an optional prop. Shared setup goes in a small helper at the common ancestor, like `events/_components/EventsTournamentScope`.

Non-component helpers, such as route URL builders, go in `lib/<domain>/` (for example `lib/events/url.ts`, `lib/tournaments/url.ts`).

### File conventions

| Location              | Layout                                                           | Exports                            | Import as                                                           |
| --------------------- | ---------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------- |
| `components/ui/`      | `button.tsx`, `button.module.css`                                | named                              | `@/components/ui/button`                                            |
| `components/<Name>/`  | `<Name>.tsx`, `<Name>.module.css`, `<Name>.types.ts`, `index.ts` | named, re-exported from `index.ts` | `@/components/<Name>`                                               |
| `app/**/_components/` | flat files named after their main export                         | named                              | relative path (`./EventsList`, `../../_components/TournamentScope`) |

- Inside `components/`, import other components through `@/components/...`, not `../`.
- Keep a component's helpers in the same file until another file needs them.
- Tests live in `tests/` and import the module under test from its real path.
