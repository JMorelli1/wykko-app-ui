import { expect, test } from "./fixtures";

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`current tournament roster uses URL identity at ${viewport.width}px`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(viewport);
    const seeded = await request.post(
      "http://127.0.0.1:8001/__test/tournaments",
      {
        data: {
          action: "seed",
          tournaments: [
            {
              name: "Earlier tournament",
              venue: "Gym",
              startTimestamp: "2026-01-01T10:00:00Z",
            },
            {
              name: "Current tournament",
              venue: "Gym",
              startTimestamp: "2026-11-01T10:00:00Z",
            },
          ],
        },
      },
    );
    expect(seeded.ok()).toBe(true);
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/overview\?tournamentId=2$/);
    await expect(
      page.getByRole("heading", { name: "Current tournament" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "No Events" }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Tournament navigation" })
      .getByRole("link", { name: "Competitors" })
      .click();
    await expect(page).toHaveURL(/\/competitors\?tournamentId=2$/);
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await page
      .getByRole("button", { name: "Register Competitor", exact: true })
      .click();
    await page.getByLabel("First name", { exact: true }).fill("Casey");
    await page.getByLabel("Last name", { exact: true }).fill("Brooks");
    await page
      .getByRole("button", { name: "Register competitor", exact: true })
      .click();
    await expect(page.getByText("Casey Brooks", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Edit Casey Brooks" }).click();
    const edit = page.getByRole("dialog", { name: "Edit competitor" });
    await expect(edit.getByRole("textbox", { name: "First name" })).toHaveValue(
      "Casey",
    );
    await expect(edit.getByRole("textbox", { name: "Last name" })).toHaveValue(
      "Brooks",
    );
    await edit.getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("link", { name: "Events", exact: true }).click();
    await expect(page).toHaveURL(/\/events\?tournamentId=2$/);
    await page.goBack();
    await expect(page.getByText("Casey Brooks", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Casey Brooks", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Delete Casey Brooks" }).click();
    await page.getByRole("button", { name: "Confirm deletion" }).click();
    await expect(page.getByText("Casey Brooks", { exact: true })).toHaveCount(
      0,
    );
    const roster = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/tournaments/1/competitors" &&
        response.request().method() === "GET",
    );
    await page.goto("/tournaments/1/competitors?view=compact");
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/competitors" &&
        url.searchParams.get("view") === "compact" &&
        url.searchParams.get("tournamentId") === "1",
    );
    expect((await roster).ok()).toBe(true);
    await expect(page.getByText(/No competitors registered yet/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("creating the first tournament navigates with its returned ID", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("button", { name: "Create Tournament", exact: true })
    .click();
  await page
    .getByLabel("Tournament Name", { exact: true })
    .fill("New tournament");
  await page.getByLabel("Venue", { exact: true }).fill("Gym");
  await page.getByLabel("Start Date", { exact: true }).fill("2026-11-15");
  await page.getByLabel("Start Time", { exact: true }).fill("10:00");
  await page
    .getByRole("button", { name: "Save Tournament", exact: true })
    .click();
  await expect(page).toHaveURL(/\/overview\?tournamentId=1$/);
  await expect(
    page.getByRole("heading", { name: "New tournament" }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Competitors" })
    .click();
  await expect(page).toHaveURL(/\/competitors\?tournamentId=1$/);
  await expect(page.getByText(/No competitors registered yet/)).toBeVisible();
});

test("keeps a tournament refresh error visible and supports keyboard retry", async ({
  page,
  request,
}) => {
  const seeded = await request.post(
    "http://127.0.0.1:8001/__test/tournaments",
    {
      data: {
        action: "seed",
        tournaments: [
          {
            name: "Current tournament",
            venue: "Gym",
            startTimestamp: "2026-11-01T10:00:00Z",
          },
        ],
      },
    },
  );
  expect(seeded.ok()).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview\?tournamentId=1$/);
  await page.getByRole("link", { name: "Competitors", exact: true }).click();
  await expect(page.getByText(/No competitors registered yet/)).toBeVisible();

  let unavailable = true;
  await page.route("**/api/tournaments/1", (route) =>
    unavailable
      ? route.fulfill({
          status: 400,
          json: {
            code: "INVALID_INPUT",
            message: "Tournament refresh failed.",
          },
        })
      : route.continue(),
  );

  await page.clock.fastForward(31_000);
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("Could not refresh tournament.");
  await page.clock.fastForward(5_000);
  await expect(alert).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  unavailable = false;
  const retry = page.getByRole("button", { name: "Try again" });
  await retry.focus();
  await expect(retry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(alert).toHaveCount(0);
  await expect(page.getByText(/No competitors registered yet/)).toBeVisible();
});
