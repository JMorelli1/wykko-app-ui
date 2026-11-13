import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: "list",
  use: { baseURL: "http://localhost:3001", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node tests/e2e/api-server.mjs",
      url: "http://127.0.0.1:8001/health",
      reuseExistingServer: false,
    },
    {
      command: "node tests/e2e/start-app.mjs",
      url: "http://localhost:3001/login",
      env: {
        API_BASE_URL: "http://127.0.0.1:8001",
        PORT: "3001",
        HOSTNAME: "127.0.0.1",
      },
      reuseExistingServer: false,
    },
  ],
});
