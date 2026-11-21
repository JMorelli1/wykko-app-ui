import { expect, test, type Page } from "@playwright/test";

const current = {
  tournamentId: 42,
  name: "Current tournament",
  venue: "Gym",
  startTimestamp: "2026-11-01T10:00:00Z",
};
const earlier = {
  ...current,
  tournamentId: 7,
  name: "Earlier tournament",
  startTimestamp: "2026-01-01T10:00:00Z",
};

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview(?:\?|$)/);
}

test("opens events for the selected tournament and returns to its Overview", async ({
  page,
}) => {
  await page.route("**/api/tournaments", (route) =>
    route.fulfill({ json: [current, earlier] }),
  );
  for (const tournament of [current, earlier]) {
    const base = `**/api/tournaments/${tournament.tournamentId}`;
    await page.route(base, (route) => route.fulfill({ json: tournament }));
    await page.route(`${base}/competitors`, (route) =>
      route.fulfill({ json: [] }),
    );
    await page.route(`${base}/rings`, (route) => route.fulfill({ json: [] }));
    await page.route(`${base}/events`, (route) =>
      route.fulfill({
        json: [
          {
            eventId: 1,
            tournamentId: tournament.tournamentId,
            name: `${tournament.name} event`,
            status: "SETUP",
          },
        ],
      }),
    );
  }

  await signIn(page);
  await expect(page).toHaveURL("/overview?tournamentId=42");
  const eventsTab = page
    .getByRole("navigation", { name: "Tournament navigation" })
    .getByRole("link", { name: "Events" });
  await eventsTab.click();
  await expect(page).toHaveURL("/events?tournamentId=42");
  await expect(eventsTab).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Current tournament event")).toBeVisible();

  await page.goto("/events?tournamentId=7");
  await expect(page.getByText("Earlier tournament event")).toBeVisible();
  await page.getByRole("link", { name: /Back to Overview/ }).click();
  await expect(page).toHaveURL("/overview?tournamentId=7");
  await expect(
    page.getByRole("heading", { name: "Earlier tournament" }),
  ).toBeVisible();

  await page.goto("/events");
  await expect(page).toHaveURL("/events?tournamentId=42");
  await expect(page.getByText("Current tournament event")).toBeVisible();
  await expect(page).toHaveTitle("Tournament Events | RingReady");
});

test("handles empty, invalid, unknown, and retired URLs", async ({ page }) => {
  await page.route("**/api/tournaments", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/api/tournaments/999", (route) =>
    route.fulfill({ status: 404, json: { code: "TOURNAMENT_NOT_FOUND" } }),
  );
  await page.goto("/events?tournamentId=7");
  await expect(page).toHaveURL("/login");
  await signIn(page);

  await page.goto("/events");
  await expect(
    page.getByRole("heading", { name: "Tournament events" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create a tournament" }),
  ).toHaveAttribute("href", "/overview");

  const workspace = page.getByRole("main");
  await page.goto("/events?tournamentId=0");
  await expect(workspace.getByRole("alert")).toContainText(
    "Invalid tournament link.",
  );

  await page.goto("/events?tournamentId=999");
  await expect(workspace.getByRole("alert")).toContainText(
    "Tournament or registration not found.",
  );
  await expect(page.getByRole("button", { name: "Create event" })).toHaveCount(
    0,
  );

  const retired = await page.goto("/tournaments/42/events");
  expect(retired?.status()).toBe(404);
});
