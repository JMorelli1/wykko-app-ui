# WYKKO: clean competitor-feature merge

> The archive-import notes below describe the original feature delivery. After alignment with `CK-38-shared-tournament-controls`, sign-in lands at `/overview`; the shared session boundary and menu wrap the incoming features. `/tournaments` shows the tournament list, and `/admin` and `/scorekeeper` reuse their respective overview screens. The working quick-setup form is available from the administrator overview.

This folder starts from the provided `wykko-app-ui-main(2).zip` and adds only the competitor UI, the fixed admin tournament form, its navigation, and needed supporting files from `wykko-app-ui(2).zip`.

## Preserved from main

- Existing administrator and scorekeeper tournament list, create, and details pages
- Tournament API routes, API client and validation logic
- Existing login/session code, tests, and package dependencies
- Existing UI components and public assets

## Added or changed

- `/admin` — working tournament Save + Cancel form. Save POSTs `/api/tournaments` and forwards to `/tournaments/{id}/competitors`. Cancel opens `/competitors`. Also links to the original tournament list.
- `/admin/tournaments` and `/admin/tournaments/new` — unchanged originals.
- `/competitors` and `/tournaments/{id}/competitors` — redesigned name-only registration, roster, update and delete screens.
- `/admin/competitors` — compatibility redirect to `/competitors`.
- API routes under `/api/tournaments/[id]/competitors` (using the same dynamic slug as the existing tournament API) and registration id, plus the competitor client/proxy.
- `/tournaments` — compatibility redirect to the team's `/admin/tournaments` list.
- Example API URL now uses `http://localhost:8080`.

## Run on Windows

1. From this folder: `corepack pnpm install --frozen-lockfile`
2. Copy config: `Copy-Item .env.example .env.local` (or update your existing .env.local to use port 8080).
3. Run: `corepack pnpm dev`
4. Start the separate optional-email Spring Boot backend with `./gradlew.bat bootTestRun --args="--spring.profiles.active=demo"`.
5. Open `/admin`, create a tournament, then open `/competitors`. Test register, edit, delete and refresh.

## Review before PR

For a clean pull request, use the team's current `main` as the Git base and copy _only the additions/changes in this archive_ onto it. Do not include deletions of team tournament files. `git diff --stat` should have **no deleted files** when using the provided main ZIP as the base. Check for upstream changes since that ZIP was downloaded before PR creation.

**Requirement change:** The original ticket requires email. The name-only feature intentionally omits it; confirm this change with the team before merging. Backend needs the separately provided optional-email implementation and scoring-module integration for delete restrictions.
