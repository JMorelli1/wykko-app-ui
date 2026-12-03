import { test as base, expect } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";

export { expect } from "@playwright/test";
export type { APIRequestContext, BrowserContext, Page } from "@playwright/test";

const SIMULATOR_PORT = 8001;
const APP_PORT = 3001;

/** This worker's contract simulator; call it inside a test or hook. */
export const simulatorURL = () =>
  `http://127.0.0.1:${SIMULATOR_PORT + test.info().parallelIndex}`;

interface Stack {
  appURL: string;
  simulatorURL: string;
}

/** Start a process and fail fast if it exits before it is ready. */
function start(args: string[], env: Record<string, string>): ChildProcess {
  const child = spawn(process.execPath, args, {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const prefix = `[${args[0]}:${env.PORT ?? env.SIM_PORT}] `;
  child.stderr?.on("data", (chunk) => process.stderr.write(prefix + chunk));
  return child;
}

/** Poll a URL until it answers, or throw after the timeout. */
async function waitFor(url: string, child: ChildProcess, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error(`${url}: process exited with ${child.exitCode}`);
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${url} was not ready after ${timeout}ms`);
}

function stop(child: ChildProcess) {
  return new Promise<void>((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", () => resolve());
    child.kill();
  });
}

// Each worker gets its own simulator and app, so workers never share
// simulator state. Tests within a worker run one at a time.
export const test = base.extend<{ resetSimulator: void }, { stack: Stack }>({
  stack: [
    async ({}, provide, workerInfo) => {
      const simPort = SIMULATOR_PORT + workerInfo.parallelIndex;
      const appPort = APP_PORT + workerInfo.parallelIndex;
      const simulatorURL = `http://127.0.0.1:${simPort}`;
      const appURL = `http://127.0.0.1:${appPort}`;
      const simulator = start(["tests/e2e/api-server.mjs"], {
        SIM_PORT: String(simPort),
      });
      const app = start([".next/standalone/server.js"], {
        PORT: String(appPort),
        HOSTNAME: "127.0.0.1",
        API_BASE_URL: simulatorURL,
      });
      try {
        await waitFor(`${simulatorURL}/health`, simulator);
        await waitFor(`${appURL}/login`, app);
        await provide({ appURL, simulatorURL });
      } finally {
        await Promise.all([stop(app), stop(simulator)]);
      }
    },
    { scope: "worker", auto: true, timeout: 90_000 },
  ],
  baseURL: async ({ stack }, provide) => provide(stack.appURL),
  // The contract simulator shares tournaments across browser sessions.
  resetSimulator: [
    async ({ request, stack }, provide) => {
      const response = await request.post(
        `${stack.simulatorURL}/__test/tournaments`,
        { data: { action: "reset" } },
      );
      expect(response.ok()).toBe(true);
      await provide();
    },
    { auto: true },
  ],
});
