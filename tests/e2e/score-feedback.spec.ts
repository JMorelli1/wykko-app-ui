import { expect, test } from "./fixtures";

test("score validation stays with the correct judge at double size", async ({
  page,
}) => {
  const base = "**/api/tournaments/7/events/41";
  await page.route(base, (route) =>
    route.fulfill({
      json: {
        eventId: 41,
        tournamentId: 7,
        name: "Sparring",
        judgeCount: 3,
        entryCount: 1,
        ring: { ringId: 1, tournamentId: 7, name: "Main ring", location: null },
        status: "IN_PROGRESS",
        resultState: null,
        scorekeeperId: 2,
      },
    }),
  );
  await page.route(base + "/entries", (route) =>
    route.fulfill({
      json: [
        {
          eventEntryId: 1,
          eventId: 41,
          registrationId: 10,
          firstName: "Alex",
          lastName: "Smith",
        },
      ],
    }),
  );
  await page.route(base + "/scores", (route) => route.fulfill({ json: [] }));
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill("scorekeeper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview/);
  await page.goto("/myevents/41?tournamentId=7");
  await page.setViewportSize({ width: 780, height: 844 });
  await page.locator("html").evaluate((root) => {
    root.style.zoom = "2";
  });
  const input = page.getByRole("spinbutton", { name: "Alex Smith, Judge 1" });
  await input.fill("11");
  await input.press("Tab");
  await expect(input).toHaveAccessibleDescription(
    /Alex Smith, Judge 1: Enter a score/,
  );
  await expect(input.locator("..").getByRole("alert")).toBeVisible();
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
