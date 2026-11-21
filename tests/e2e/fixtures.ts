import { expect, test as base } from "@playwright/test";

export { expect } from "@playwright/test";
export type { APIRequestContext, BrowserContext, Page } from "@playwright/test";

// The contract simulator shares tournaments across browser sessions.
export const test = base.extend<{ resetSimulator: void }>({
  resetSimulator: [
    async ({ request }, use) => {
      const response = await request.post(
        "http://127.0.0.1:8001/__test/tournaments",
        { data: { action: "reset" } },
      );
      expect(response.ok()).toBe(true);
      await use();
    },
    { auto: true },
  ],
});
