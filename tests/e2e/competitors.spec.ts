import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });
for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
]) {
  test(`current tournament roster uses URL identity at ${viewport.width}px`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(viewport);
    await request.post("http://127.0.0.1:8001/__test/tournaments", {
      data: { action: "reset" },
    });
    await request.post("http://127.0.0.1:8001/__test/tournaments", {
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
    });
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/overview\?tournamentId=2$/);
    await expect(
      page.getByRole("heading", { name: "No Events" }),
    ).toBeVisible();
    await page
      .getByRole("navigation", { name: "Tournament navigation" })
      .getByRole("link", { name: "Competitors" })
      .click();
    await expect(page).toHaveURL(/\/competitors\?tournamentId=2$/);
    await expect(
      page.getByText("Current tournament", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await page
      .getByRole("button", { name: "Register competitor / walk-in" })
      .click();
    await page.getByLabel("First name *").fill("Casey");
    await page.getByLabel("Last name *").fill("Brooks");
    await page
      .getByRole("button", { name: "Register competitor", exact: true })
      .click();
    await expect(page.getByText("Casey Brooks", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "View Casey Brooks" }).click();
    await expect(page.getByRole("dialog")).toContainText("Casey Brooks");
    await page.getByRole("button", { name: "Close", exact: true }).click();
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
    await page.goto("/tournaments/1/competitors?view=compact");
    await expect(page).toHaveURL(/\/competitors\?view=compact&tournamentId=1$/);
    await expect(
      page.getByText("Earlier tournament", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("creating the first tournament navigates with its returned ID", async ({
  page,
  request,
}) => {
  await request.post("http://127.0.0.1:8001/__test/tournaments", {
    data: { action: "reset" },
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Tournament Name", { exact: true })
    .fill("New tournament");
  await page.getByLabel("Venue", { exact: true }).fill("Gym");
  await page.getByLabel("Start Date", { exact: true }).fill("2026-11-15");
  await page.getByLabel("Start Time", { exact: true }).fill("10:00");
  await page
    .getByRole("button", { name: "Save Tournament", exact: true })
    .click();
  await expect(page).toHaveURL(/\/competitors\?tournamentId=1$/);
  await expect(page.getByText("New tournament", { exact: true })).toBeVisible();
  await expect(page.getByText(/No competitors registered yet/)).toBeVisible();
});
