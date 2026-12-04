import {
  expect,
  simulatorURL,
  test,
  type APIRequestContext,
  type Page,
} from "./fixtures";

test.use({ timezoneId: "America/Chicago", locale: "en-US" });

async function seedTournaments(request: APIRequestContext) {
  const seeded = await request.post(`${simulatorURL()}/__test/tournaments`, {
    data: {
      action: "seed",
      tournaments: [
        {
          name: "Spring Open",
          venue: "Gym",
          startTimestamp: "2026-04-11T14:00:00Z",
          status: "CLOSED",
        },
        {
          name: "Fall Classic",
          venue: "Gym",
          startTimestamp: "2026-10-24T15:00:00Z",
          status: "SETUP",
        },
        {
          name: "Winter Cup",
          venue: "Gym",
          startTimestamp: "2026-12-12T15:00:00Z",
          status: "SETUP",
        },
      ],
    },
  });
  expect(seeded.ok()).toBe(true);
}

async function signIn(page: Page, email = "admin@example.com") {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(
    email.startsWith("scorekeeper") ? "/myevents" : /\/overview(?:\?|$)/,
  );
}

async function openManageTournaments(page: Page) {
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("button", { name: "Manage tournaments" }).click();
  const dialog = page.getByRole("dialog", { name: "Manage tournaments" });
  await expect(dialog).toBeVisible();
  return dialog;
}

const row = (dialog: ReturnType<Page["getByRole"]>, name: string) =>
  dialog.getByRole("listitem").filter({ hasText: name });

test("an administrator activates one tournament and exports a closed one", async ({
  page,
  request,
}) => {
  await seedTournaments(request);
  await signIn(page);
  const dialog = await openManageTournaments(page);

  const fall = row(dialog, "Fall Classic");
  const winter = row(dialog, "Winter Cup");
  await expect(fall.getByText("Setup")).toBeVisible();
  await fall.getByRole("button", { name: "Make active" }).click();
  await expect(fall.getByText("Active")).toBeVisible();
  await expect(fall.getByRole("button")).toHaveCount(0);
  await expect(
    winter.getByRole("button", { name: "Make active" }),
  ).toBeDisabled();
  await expect(
    dialog.getByText(/Close Fall Classic before activating another tournament/),
  ).toBeVisible();

  const spring = row(dialog, "Spring Open");
  const downloading = page.waitForEvent("download");
  await spring.getByRole("button", { name: "Export results" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("Spring Open Results.xlsx");

  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: /Account menu/ }),
  ).toBeFocused();
});

test("an administrator creates a tournament from Manage tournaments", async ({
  page,
}) => {
  await signIn(page);
  const dialog = await openManageTournaments(page);
  await dialog.getByRole("button", { name: "Create tournament" }).click();

  const form = page.getByRole("dialog", { name: "Create tournament" });
  await form.getByLabel("Tournament Name", { exact: true }).fill("Autumn Open");
  await form.getByLabel("Venue", { exact: true }).fill("Gym");
  await form.getByLabel("Start Date", { exact: true }).fill("2026-10-24");
  await form.getByLabel("Start Time", { exact: true }).fill("10:00");
  await form.getByRole("button", { name: "Save Tournament" }).click();

  const manage = page.getByRole("dialog", { name: "Manage tournaments" });
  await expect(manage.getByText("Autumn Open created.")).toBeVisible();
  const created = row(manage, "Autumn Open");
  await expect(created.getByText("Setup")).toBeVisible();
  await expect(
    created.getByRole("button", { name: "Make active" }),
  ).toBeEnabled();
});

test("an administrator opens another tournament from Manage tournaments", async ({
  page,
  request,
}) => {
  await seedTournaments(request);
  await signIn(page);
  await page.getByRole("link", { name: "Competitors" }).click();
  await expect(page).toHaveURL(/\/competitors\?tournamentId=\d+/);

  const dialog = await openManageTournaments(page);
  await dialog.getByRole("link", { name: "Spring Open" }).click();

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/competitors\?tournamentId=1$/);
  await expect(page.getByRole("banner").getByText("Spring Open")).toBeVisible();

  const reopened = await openManageTournaments(page);
  await expect(
    row(reopened, "Spring Open").getByText("Viewing", { exact: true }),
  ).toBeVisible();
});

test("admins open the active tournament, or the latest one when none is active", async ({
  page,
  request,
}) => {
  await seedTournaments(request);
  await signIn(page);
  // No tournament is active yet, so the latest one opens.
  await expect(page).toHaveURL("/overview?tournamentId=3");

  const dialog = await openManageTournaments(page);
  await row(dialog, "Fall Classic")
    .getByRole("button", { name: "Make active" })
    .click();
  await expect(row(dialog, "Fall Classic").getByText("Active")).toBeVisible();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  await page.goto("/events");
  await expect(page).toHaveURL("/events?tournamentId=2");
});

test("scorekeepers have no Manage tournaments option", async ({ page }) => {
  await signIn(page, "scorekeeper@example.com");
  await page.getByRole("button", { name: /Account menu/ }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Manage tournaments" }),
  ).toHaveCount(0);
});

test("scorekeepers switch tournaments from the account menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/me/assigned-tournaments", (route) =>
    route.fulfill({
      json: [
        {
          tournamentId: 5,
          name: "Spring Open",
          status: "CLOSED",
          startTimestamp: "2026-04-11T14:00:00Z",
        },
        {
          tournamentId: 6,
          name: "Fall Classic",
          status: "ACTIVE",
          startTimestamp: "2026-10-24T15:00:00Z",
        },
      ],
    }),
  );
  await page.route(/\/api\/tournaments\/\d+\/events$/, (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill("scorekeeper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/myevents?tournamentId=6");
  await expect(
    page.getByRole("link", { name: "Switch tournament" }),
  ).toHaveCount(0);

  const menu = page.getByRole("button", { name: /Account menu/ });
  await menu.click();
  await page.getByRole("button", { name: "Switch tournament" }).click();
  const dialog = page.getByRole("dialog", { name: "Switch tournament" });
  await expect(row(dialog, "Fall Classic").getByText("Viewing")).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: /Make active|Export/ }),
  ).toHaveCount(0);
  const box = await dialog.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);

  await dialog.getByRole("link", { name: "Spring Open" }).click();
  await expect(page).toHaveURL("/myevents?tournamentId=5");
  await expect(dialog).toHaveCount(0);
  await menu.click();
  await page.getByRole("button", { name: "Switch tournament" }).click();
  await expect(row(dialog, "Spring Open").getByText("Viewing")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(menu).toBeFocused();
});
