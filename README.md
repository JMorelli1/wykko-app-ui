This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Tests and build

Use Node.js 24 and pnpm 10.11.0 to match CI.

```bash
pnpm test        # Run the Vitest tests once
pnpm test:watch  # Rerun tests while editing
pnpm build      # Create the production build
```

Tests use React Testing Library and jsdom. The initial tests cover the home page
and button click and disabled behavior. Add tests in `tests/` using the
`.test.ts` or `.test.tsx` extension.

The [GitHub Actions workflow](.github/workflows/ci.yml) installs dependencies
from the pnpm lockfile, runs the tests, and builds the app on every pull request
targeting `main`. It can also be run manually from the Actions tab.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
