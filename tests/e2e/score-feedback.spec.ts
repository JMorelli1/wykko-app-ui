import { expect, test } from "./fixtures";

test("competitor score cards wrap on phones and keep scoring keyboard accessible", async ({
  page,
}) => {
  const base = "**/api/tournaments/7/events/41";
  let posted = false;
  let publishedRequests = 0;
  const standings = {
    eventId: 41,
    judgeCount: 7,
    standings: [
      {
        eventEntryId: 1,
        registrationId: 10,
        firstName: "Alex",
        lastName: "Smith",
        placementTotal: 7,
        average: 1,
        place: 1,
      },
      {
        eventEntryId: 2,
        registrationId: 11,
        firstName: "Sofia",
        lastName: "Montgomery-Worthington",
        placementTotal: 14,
        average: 2,
        place: 2,
      },
    ],
  };
  await page.route(base, (route) =>
    route.fulfill({
      json: {
        eventId: 41,
        tournamentId: 7,
        name: "Sparring",
        judgeCount: 7,
        entryCount: 2,
        ring: { ringId: 1, tournamentId: 7, name: "Main ring", location: null },
        status: posted ? "FINISHED" : "IN_PROGRESS",
        resultState: posted ? "PUBLISHED" : null,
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
        {
          eventEntryId: 2,
          eventId: 41,
          registrationId: 11,
          firstName: "Sofia",
          lastName: "Montgomery-Worthington",
        },
      ],
    }),
  );
  await page.route(base + "/scores", (route) => route.fulfill({ json: [] }));
  await page.route(base + "/scores/calculate", (route) =>
    route.fulfill({ json: standings }),
  );
  await page.route(base + "/scores/post", (route) => {
    posted = true;
    return route.fulfill({ status: 204 });
  });
  await page.route(base + "/scores/published", (route) => {
    publishedRequests++;
    return publishedRequests === 1
      ? route.fulfill({
          status: 409,
          json: { message: "Published results are temporarily unavailable." },
        })
      : route.fulfill({ json: standings });
  });
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill("scorekeeper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/myevents/41?tournamentId=7");
  const cards = page.getByRole("region", { name: "Competitor scores" });
  const alex = cards.getByRole("region", { name: "Alex Smith" });
  const sofia = cards.getByRole("region", {
    name: "Sofia Montgomery-Worthington",
  });
  await expect(alex.getByRole("spinbutton")).toHaveCount(7);
  await expect(sofia.getByRole("spinbutton")).toHaveCount(7);

  const judgeRows = () =>
    alex.getByRole("spinbutton").evaluateAll((fields) => {
      return new Set(fields.map((field) => field.getBoundingClientRect().top))
        .size;
    });

  expect(await judgeRows()).toBe(1);
  for (const width of [360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await judgeRows()).toBeGreaterThan(1);
    expect(await judgeRows()).toBeLessThan(7);
    expect(
      await cards.evaluate(
        (region) => region.scrollWidth <= region.clientWidth,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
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
  await expect(sofia.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();
  expect(
    await cards.evaluate((region) => region.scrollWidth <= region.clientWidth),
  ).toBe(true);
  for (let judge = 2; judge < 7; judge++) {
    await expect(
      page.getByRole("spinbutton", { name: `Alex Smith, Judge ${judge}` }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
  }
  const lastJudge = page.getByRole("spinbutton", {
    name: "Alex Smith, Judge 7",
  });
  await expect(lastJudge).toBeFocused();
  expect(
    await lastJudge.evaluate((element) => {
      const region = element.closest('[role="region"]')!;
      const input = element.getBoundingClientRect();
      const bounds = region.getBoundingClientRect();
      return input.left >= bounds.left && input.right <= bounds.right;
    }),
  ).toBe(true);
  await page.keyboard.press("Tab");
  await expect(
    sofia.getByRole("spinbutton", {
      name: "Sofia Montgomery-Worthington, Judge 1",
    }),
  ).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  await page.getByRole("button", { name: "Calculate results" }).click();
  await expect(
    page.getByRole("heading", { name: "Review results" }),
  ).toBeFocused();
  const post = page.getByRole("button", { name: "Post scores" });
  await post.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Post scores?" });
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    dialog.getByRole("button", { name: "Confirm posting" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(post).toBeFocused();

  await post.press("Enter");
  await dialog.getByRole("button", { name: "Confirm posting" }).press("Enter");
  await expect(
    page.getByRole("group", { name: "Published standings" }),
  ).toBeFocused();
  const published = page.getByRole("region", { name: "Published results" });
  await expect(published.getByRole("alert")).toContainText(
    "Unable to load published results.",
  );
  await published.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("table", { name: "Standings" })).toBeVisible();
  await expect(lastJudge).toBeDisabled();
  await page.reload();
  await expect(
    page.getByText("Scores posted. Event changes are locked."),
  ).toBeVisible();
  await expect(lastJudge).toBeDisabled();
});
