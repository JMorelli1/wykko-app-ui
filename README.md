# RingReady UI

A Next.js tournament workspace for WYKKO administrators and scorekeepers.

## Run locally

Use Node.js 24 and pnpm 10.11.0. Start the API on port 8000, then run:

```sh
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Open `http://localhost:3000`. Use an account from your API.

See [Login and sessions](docs/authentication.md) for configuration, code structure,
troubleshooting, deployment, and real API checks.

## Project structure

See [Project structure](docs/structure.md) for where routes, route-specific
components, and shared components live, and the conventions for each.

## Checks

```sh
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
```

The browser tests build the app, then each Playwright worker starts its own
test-only API (port 8001 + n) and standalone production UI (port 3001 + n), so
workers never share data. They do not use or modify your real API. Choose the
worker count with `pnpm exec playwright test --workers=4`.
CI runs formatting, lint, type checking, unit tests, the production build, and
Chromium tests.

## Styling

Login, workspace placeholders, and their shared controls use CSS Modules.
The login screen follows the Figma mobile design and adapts to desktop. The
existing Tailwind setup remains available for unrelated features.

Colors and effects are centralized in `app/theme`, with shared light and dark
roles for CSS Modules and Tailwind. See [Application theme](docs/theme.md) for
token names, examples, and guidance on adding colors.
