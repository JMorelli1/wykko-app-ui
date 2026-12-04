import { cpSync, existsSync } from "node:fs";

// Match the Dockerfile's standalone packaging, including images and CSS assets.
export default function globalSetup() {
  if (!existsSync(".next/standalone/server.js"))
    throw new Error("Run `pnpm build` before the e2e tests.");
  cpSync("public", ".next/standalone/public", { recursive: true });
  cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
}
