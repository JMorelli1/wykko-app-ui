import { expect, test } from "./fixtures";

test("competitor score cards wrap on phones and keep scoring keyboard accessible", async ({
  page,
}) => {
  await page.route("**/api/me/assigned-tournaments", (route) =>
    route.fulfill({
      json: [
        {
          tournamentId: 7,
          name: "Open",
          startTimestamp: "2026-11-01T10:00:00Z",
          status: "ACTIVE",
        },
      ],
    }),
  );
  const base = "**/api/tournaments/7/events/41";
  let posted = false;
  let unposted = false;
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
        status: posted || unposted ? "FINISHED" : "IN_PROGRESS",
        resultState: posted ? "PUBLISHED" : unposted ? "DRAFT" : null,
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
  const scores = [1, 2].flatMap((eventEntryId) =>
    Array.from({ length: 7 }, (_, i) => ({
      eventEntryId,
      registrationId: eventEntryId + 9,
      eventId: 41,
      judgeChairNumber: i + 1,
      score: eventEntryId + 7,
    })),
  );
  await page.route(base + "/scores", (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ json: scores });
    const edit = route.request().postDataJSON();
    const saved = scores.find(
      (s) =>
        s.eventEntryId === edit.entryId &&
        s.judgeChairNumber === edit.judgeChairNumber,
    )!;
    saved.score = edit.score;
    return route.fulfill({ json: saved });
  });
  await page.route(base + "/scores/calculate", (route) =>
    route.fulfill({ json: standings }),
  );
  await page.route(base + "/scores/post", (route) => {
    posted = true;
    return route.fulfill({ status: 204 });
  });
  await page.route(base + "/scores/unpost", (route) => {
    posted = false;
    unposted = true;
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
  await expect(page).toHaveURL(/\/myevents/);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/myevents/41?tournamentId=7");
  const cards = page.getByRole("region", { name: "Competitor scores" });
  const alex = cards.getByRole("region", { name: "Alex Smith" });
  const sofia = cards.getByRole("region", {
    name: "Sofia Montgomery-Worthington",
  });
  await expect(alex.getByRole("textbox")).toHaveCount(7);
  await expect(sofia.getByRole("textbox")).toHaveCount(7);

  const judgeRows = () =>
    alex.getByRole("textbox").evaluateAll((fields) => {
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
  const input = page.getByRole("textbox", { name: "Alex Smith, Judge 1" });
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
      page.getByRole("textbox", { name: `Alex Smith, Judge ${judge}` }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
  }
  const lastJudge = page.getByRole("textbox", {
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
    sofia.getByRole("textbox", {
      name: "Sofia Montgomery-Worthington, Judge 1",
    }),
  ).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  await expect(input).toHaveAttribute("inputmode", "decimal");
  await input.fill("9,875");
  await input.press("Enter");
  await page.getByRole("button", { name: "Calculate results" }).click();
  await expect(page).toHaveURL(/\/myevents\/41\/results\?tournamentId=7$/);
  const panel = page.getByRole("region", { name: "Calculate results" });
  await expect(panel.getByText("Ready to calculate")).toBeVisible();
  await panel.getByRole("button", { name: "Calculate results" }).click();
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
  await expect(page.getByRole("list", { name: "Standings" })).toBeVisible();
  await expect(
    published.getByRole("link", { name: "Presentation view" }),
  ).toHaveCount(0);

  await page.goto("/myevents/41?tournamentId=7");
  await expect(
    page.getByText(/Scores posted\. Event changes are locked\./),
  ).toBeVisible();
  await expect(lastJudge).toHaveCount(0);
  await page.getByRole("link", { name: "View results" }).click();

  const unpost = page.getByRole("button", { name: "Unpost results" });
  await unpost.click();
  const unpostDialog = page.getByRole("dialog", { name: "Unpost results?" });
  await unpostDialog.getByRole("button", { name: "Confirm unpost" }).click();

  // Unposting returns to score entry to correct, recalculate, and repost.
  await expect(page).toHaveURL(/\/myevents\/41\?tournamentId=7$/);
  await expect(page.getByText("Results unposted.")).toBeVisible();
  await expect(lastJudge).toBeEnabled();
  await lastJudge.fill("8.25");
  await lastJudge.press("Enter");
  await page.getByRole("button", { name: "Calculate results" }).click();
  await expect(page).toHaveURL(/\/myevents\/41\/results\?tournamentId=7$/);
  await panel.getByRole("button", { name: "Calculate results" }).click();
  const review = page.getByRole("region", { name: "Results review" });
  await expect(review).toBeVisible();

  // Editing scores from the review discards the draft rather than restoring it.
  await review.getByRole("link", { name: "Edit scores" }).click();
  await expect(lastJudge).toBeEnabled();
  await page.getByRole("button", { name: "Calculate results" }).click();
  await expect(panel.getByText("Ready to calculate")).toBeVisible();
  await expect(review).toHaveCount(0);
  await panel.getByRole("button", { name: "Calculate results" }).click();
  await review.getByRole("button", { name: "Post scores" }).click();
  await page
    .getByRole("dialog", { name: "Post scores?" })
    .getByRole("button", { name: "Confirm posting" })
    .click();
  await expect(
    page.getByRole("button", { name: "Unpost results" }),
  ).toBeVisible();
  await expect(page.getByRole("list", { name: "Standings" })).toBeVisible();
});

test("runs an assigned event from ringside setup through publication", async ({
  page,
}) => {
  const tournament = {
    tournamentId: 7,
    name: "Autumn Open",
    startTimestamp: "2026-10-10T10:00:00Z",
    status: "ACTIVE",
  };
  const ring = { tournamentId: 7, ringId: 1, name: "North", location: null };
  const destination = { ...ring, ringId: 2, name: "South" };
  const event = {
    eventId: 41,
    tournamentId: 7,
    name: "Forms",
    status: "SETUP",
    ring,
    judgeCount: 1,
    scorekeeperId: 2,
    resultState: "STALE",
  };
  const competitor = {
    registrationId: 20,
    tournamentId: 7,
    firstName: "Kim",
    lastName: "Lee",
  };
  const entry = { ...competitor, eventEntryId: 2, eventId: 41 };
  let entries = [
    { ...entry, eventEntryId: 1, registrationId: 19, firstName: "Pat" },
  ];
  const base = "**/api/tournaments/7/events";
  await page.route("**/api/me/assigned-tournaments", (route) =>
    route.fulfill({
      json: [
        tournament,
        { ...tournament, tournamentId: 8, name: "Winter Open" },
      ],
    }),
  );
  await page.route(base, (route) => route.fulfill({ json: [event] }));
  await page.route(base + "/41", (route) => route.fulfill({ json: event }));
  await page.route(base + "/41/available-rings", (route) =>
    route.fulfill({ json: [destination] }),
  );
  await page.route(base + "/assignToRing", (route) => {
    event.ring = destination;
    return route.fulfill({ json: event });
  });
  await page.route(base + "/41/eligible-competitors", (route) =>
    route.fulfill({ json: [competitor] }),
  );
  await page.route(base + "/41/entries", (route) => {
    if (route.request().method() === "POST") {
      entries.push(entry);
      return route.fulfill({ status: 201, json: entry });
    }
    return route.fulfill({ json: entries });
  });
  await page.route(base + "/41/entries/1", (route) => {
    entries = entries.filter((e) => e.eventEntryId !== 1);
    return route.fulfill({ status: 204 });
  });
  const score = { ...entry, judgeChairNumber: 1, score: 0 };
  await page.route(base + "/41/scores", (route) => {
    if (route.request().method() === "PUT") {
      event.status = "IN_PROGRESS";
      return route.fulfill({ json: score });
    }
    return route.fulfill({ json: event.status === "SETUP" ? [] : [score] });
  });
  const results = {
    eventId: 41,
    judgeCount: 1,
    standings: [{ ...entry, placementTotal: 1, average: 1, place: 1 }],
  };
  await page.route(base + "/41/scores/calculate", (route) =>
    route.fulfill({ json: results }),
  );
  await page.route(base + "/41/scores/post", (route) => {
    event.status = "FINISHED";
    event.resultState = "PUBLISHED";
    return route.fulfill({ status: 204 });
  });
  await page.route(base + "/41/scores/published", (route) =>
    route.fulfill({ json: results }),
  );
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill("scorekeeper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: /Autumn Open/ }).click();
  await expect(
    page.getByRole("button", { name: "Account menu for Alex Morgan" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open Forms" }).click();
  await expect(page).toHaveURL(/\/myevents\/\d+\?/);
  const scoringURL = page.url();
  await page.getByText("Ring setup and roster", { exact: true }).click();
  await page.getByRole("button", { name: "Move ring" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "South" }).check();
  await dialog.getByRole("button", { name: "Move ring" }).click();
  await page.getByRole("button", { name: "Add competitors" }).click();
  await dialog.getByRole("checkbox", { name: /Kim Lee/ }).check();
  await dialog.getByRole("button", { name: "Add competitors" }).click();
  const input = page.getByRole("textbox", { name: "Kim Lee, Judge 1" });
  await input.fill("0");
  await input.press("Enter");
  await expect(page.getByText("1 of 1 judge scores saved")).toBeVisible();
  await page
    .getByRole("listitem")
    .filter({ hasText: "Pat Lee" })
    .getByRole("button", { name: "Remove" })
    .click();
  await dialog.getByRole("button", { name: "Confirm removal" }).click();
  await page.getByRole("button", { name: "Calculate results" }).click();
  await page
    .getByRole("region", { name: "Calculate results" })
    .getByRole("button", { name: "Calculate results" })
    .click();
  await page.getByRole("button", { name: "Post scores", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm posting" }).click();
  await expect(
    page.getByRole("group", { name: "Published standings" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to My Events" }).click();
  await expect(page).toHaveURL(/\/myevents\?tournamentId=\d+$/);
  await page.goto(scoringURL);
  await expect(page.getByRole("link", { name: "View results" })).toBeVisible();
  await expect(input).toHaveCount(0);
});
