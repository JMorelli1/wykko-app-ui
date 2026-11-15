import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

// Runs against the contract simulator (tests/e2e/api-server.mjs, port 8001) and the built app, like auth.spec.ts.
// Tournaments are shared by every session in the simulator, so the tests in this file run one after another
// and start from an empty list. The time zone is pinned so times are predictable.
test.describe.configure({ mode: "serial" });
test.use({ timezoneId: "America/Chicago", locale: "en-US" });

const SIMULATOR = "http://127.0.0.1:8001";
const viewports = {
  phone: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  laptop: { width: 1280, height: 800 },
} as const;

async function simulate(
  request: APIRequestContext,
  action: "reset" | "failNextSave",
) {
  const response = await request.post(`${SIMULATOR}/__test/tournaments`, {
    data: { action },
  });
  expect(response.ok()).toBeTruthy();
}

async function signIn(page: Page, email = "admin@example.com") {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview$/);
}

async function fillTournament(page: Page, name = "Sunshine Classic") {
  await page.getByLabel("Tournament name", { exact: true }).fill(name);
  await page.getByLabel("Venue", { exact: true }).fill("Jinks Middle School");
  await page.getByLabel("Start date", { exact: true }).fill("2026-09-12");
  await page.getByLabel("Start time", { exact: true }).fill("10:00");
}

const createButton = (page: Page) =>
  page.getByRole("button", { name: "Create tournament", exact: true });

// Next.js also renders a route-announcer alert outside the page's main content.
const alert = (page: Page) => page.getByRole("main").getByRole("alert");

const fitsScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test.beforeEach(async ({ request }) => simulate(request, "reset"));

for (const [device, viewport] of Object.entries(viewports)) {
  test.describe(`on a ${device}`, () => {
    test.use({ viewport });

    test("an administrator creates, lists, opens and refreshes a tournament", async ({
      page,
    }) => {
      await signIn(page);
      await page.getByRole("link", { name: "Manage tournaments" }).click();
      await expect(page).toHaveURL(/\/admin\/tournaments$/);

      // Empty list: a message and the create action.
      await expect(
        page.getByText("No tournaments have been created yet."),
      ).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await page.getByRole("link", { name: "Create tournament" }).click();

      // The form shows its time zone and fits the screen.
      await expect(
        page.getByRole("heading", { name: "Create tournament", exact: true }),
      ).toBeVisible();
      await fillTournament(page);
      await expect(
        page.getByText(/Time zone: America\/Chicago \(CDT, UTC-05:00\)/),
      ).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await createButton(page).click();

      // The saved record is retrieved and shown, and survives a refresh.
      await expect(page).toHaveURL(/\/admin\/tournaments\/\d+\?created=1$/);
      await expect(
        page.getByRole("heading", { name: "Sunshine Classic", exact: true }),
      ).toBeVisible();
      await expect(page.getByText("Tournament created.")).toBeVisible();
      await expect(page.getByText("Jinks Middle School")).toBeVisible();
      await expect(page.getByText(/Sep 12, 2026, 10:00\sAM CDT/)).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Sunshine Classic", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/Sep 12, 2026, 10:00\sAM CDT/)).toBeVisible();

      // The instant the admin selected is exactly what the API stored: 10:00 at -05:00 is 15:00 UTC.
      const stored = await (await page.request.get("/api/tournaments")).json();
      expect(stored).toEqual([
        {
          id: expect.any(Number),
          name: "Sunshine Classic",
          venue: "Jinks Middle School",
          startTimestamp: "2026-09-12T15:00:00Z",
        },
      ]);

      // It is in the list and can be opened from there.
      await page.getByRole("link", { name: "← All tournaments" }).click();
      await expect(
        page.getByRole("heading", { name: "Sunshine Classic", level: 2 }),
      ).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await page.getByRole("link", { name: "Open Sunshine Classic" }).click();
      await expect(
        page.getByRole("heading", {
          name: "Sunshine Classic",
          exact: true,
          level: 1,
        }),
      ).toBeVisible();
      await expect(page.getByText("Tournament created.")).toHaveCount(0);
    });
  });
}

test("another administrator sees tournaments created by the first", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto("/admin/tournaments/new");
  await fillTournament(page);
  await createButton(page).click();
  await expect(page).toHaveURL(/\/admin\/tournaments\/(\d+)\?created=1$/);
  const id = page.url().match(/tournaments\/(\d+)\?/)![1];

  const separate = await browser.newContext();
  try {
    const other = await separate.newPage();
    await signIn(other, "second-admin@example.com");
    await other.goto("/admin/tournaments");
    await expect(
      other.getByRole("heading", { name: "Sunshine Classic", level: 2 }),
    ).toBeVisible();
    await other.goto(`/admin/tournaments/${id}`);
    await expect(other.getByText("Jinks Middle School")).toBeVisible();
    await expect(other.getByText(/Sep 12, 2026, 10:00\sAM CDT/)).toBeVisible();
  } finally {
    await separate.close();
  }
});

test("a scorekeeper cannot see or use the tournament workflow", async ({
  page,
}) => {
  await signIn(page, "scorekeeper@example.com");
  await page.goto("/admin/tournaments");
  await expect(
    page.getByRole("alert").filter({ hasText: "Access denied." }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create tournament" }),
  ).toHaveCount(0);
  await page.goto("/admin/tournaments/new");
  await expect(
    page.getByRole("alert").filter({ hasText: "Access denied." }),
  ).toBeVisible();
  await expect(page.getByLabel("Tournament name", { exact: true })).toHaveCount(
    0,
  );
  // The API refuses them as well, not only the screens.
  expect((await page.request.get("/api/tournaments")).status()).toBe(403);
});

test("signed-out visitors are sent to sign in and the API refuses them", async ({
  page,
  request,
}) => {
  for (const path of [
    "/admin/tournaments",
    "/admin/tournaments/new",
    "/admin/tournaments/1",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  const response = await request.get("/api/tournaments");
  expect(response.status()).toBe(401);
  expect(await response.json()).toMatchObject({ code: "UNAUTHENTICATED" });
});

test("invalid entries are explained, and a failed save keeps them and can be retried", async ({
  page,
  request,
}) => {
  await signIn(page);
  await page.goto("/admin/tournaments/new");

  await createButton(page).click();
  await expect(page.getByText("Enter a tournament name.")).toBeVisible();
  await expect(page.getByText("Enter a venue.")).toBeVisible();
  await expect(page.getByText("Choose a start date.")).toBeVisible();
  await expect(page.getByText("Choose a start time.")).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/tournaments\/new$/);

  // A time skipped when clocks move forward is explained, not silently moved.
  await fillTournament(page);
  await page.getByLabel("Start date", { exact: true }).fill("2026-03-08");
  await page.getByLabel("Start time", { exact: true }).fill("02:30");
  await createButton(page).click();
  await expect(
    page.getByText(/doesn’t exist on 2026-03-08 in America\/Chicago/),
  ).toBeVisible();

  // The API fails to save: the entries stay and nothing is reported as saved.
  await page.getByLabel("Start date", { exact: true }).fill("2026-09-12");
  await page.getByLabel("Start time", { exact: true }).fill("10:00");
  await simulate(request, "failNextSave");
  await createButton(page).click();
  await expect(alert(page)).toContainText("The tournament wasn’t saved.");
  await expect(page.getByLabel("Tournament name", { exact: true })).toHaveValue(
    "Sunshine Classic",
  );
  await expect(page.getByLabel("Venue", { exact: true })).toHaveValue(
    "Jinks Middle School",
  );
  await expect(page.getByLabel("Start date", { exact: true })).toHaveValue(
    "2026-09-12",
  );
  await expect(page.getByLabel("Start time", { exact: true })).toHaveValue(
    "10:00",
  );
  await expect(page).toHaveURL(/\/admin\/tournaments\/new$/);
  expect(await (await page.request.get("/api/tournaments")).json()).toEqual([]);

  // Submitting the same entries again works.
  await createButton(page).click();
  await expect(page).toHaveURL(/\/admin\/tournaments\/\d+\?created=1$/);
  await expect(
    page.getByRole("heading", {
      name: "Sunshine Classic",
      exact: true,
      level: 1,
    }),
  ).toBeVisible();
});

test("a connection failure while saving keeps the entries and does not report success", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/tournaments/new");
  await fillTournament(page);
  await page.route("**/api/tournaments", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await createButton(page).click();
  await expect(alert(page)).toContainText(
    "We couldn’t confirm the tournament was saved.",
  );
  await expect(page.getByLabel("Tournament name", { exact: true })).toHaveValue(
    "Sunshine Classic",
  );
  await expect(page).toHaveURL(/\/admin\/tournaments\/new$/);
  await expect(page.getByText("Tournament created.")).toHaveCount(0);
});

test("a tournament that does not exist shows a not-found message", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin/tournaments/99999");
  await expect(alert(page)).toContainText("Tournament not found.");
  await expect(
    page.getByRole("link", { name: "Back to tournaments" }),
  ).toBeVisible();
  await page.goto("/admin/tournaments/not-a-number");
  await expect(alert(page)).toContainText("Tournament not found.");
});
