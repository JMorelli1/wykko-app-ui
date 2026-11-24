import { expect, test, type Page } from "./fixtures";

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
            judgeCount: 3,
            entryCount: 0,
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
  await page
    .getByRole("navigation", { name: "Tournament navigation" })
    .getByRole("link", { name: "Overview", exact: true })
    .click();
  await expect(page).toHaveURL("/overview?tournamentId=7");
  await expect(
    page.getByRole("heading", { name: "Earlier tournament" }),
  ).toBeVisible();

  await page.goto("/events");
  await expect(page).toHaveURL("/events?tournamentId=42");
  await expect(page.getByText("Current tournament event")).toBeVisible();
  await expect(page).toHaveTitle("Tournament Events | RingReady");
});

test("lays out event cards across screen sizes and supports keyboard actions", async ({
  page,
}) => {
  const longName = "LongEventName".repeat(12);
  const sparring = {
    eventId: 1,
    tournamentId: current.tournamentId,
    name: "Sparring",
    judgeCount: 5,
    entryCount: 0,
    status: "SETUP",
  };
  const events = [
    sparring,
    { ...sparring, eventId: 2, name: longName },
    ...["Forms", "Weapons", "Breaking"].map((name, index) => ({
      ...sparring,
      eventId: index + 3,
      name,
    })),
  ];
  let listedEvents = [sparring];
  const base = `**/api/tournaments/${current.tournamentId}`;
  await page.route("**/api/tournaments", (route) =>
    route.fulfill({ json: [current] }),
  );
  await page.route(base, (route) => route.fulfill({ json: current }));
  await page.route(`${base}/events`, (route) => {
    if (route.request().method() === "POST") {
      const { name, judgeCount } = route.request().postDataJSON();
      return route.fulfill({
        status: 201,
        json: { ...sparring, eventId: 6, name, judgeCount },
      });
    }
    return route.fulfill({ json: listedEvents });
  });
  await page.route(`${base}/events/1`, async (route) => {
    const method = route.request().method();
    if (method === "PATCH") {
      const { name } = route.request().postDataJSON();
      await route.fulfill({ json: { ...sparring, name } });
    } else if (method === "DELETE") {
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({ json: sparring });
    }
  });
  await signIn(page);
  await page.goto(`/events?tournamentId=${current.tournamentId}`);

  const first = page.getByRole("article", { name: "Sparring", exact: true });
  const second = page.getByRole("article", { name: longName });
  await expect(first).toBeVisible();
  expect((await first.boundingBox())!.width).toBeLessThanOrEqual(352);

  listedEvents = events;
  await page.reload();
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(5);
  await expect(second).toBeVisible();

  for (const [width, columns] of [
    [720, 2],
    [1024, 3],
    [1920, 4],
  ]) {
    await page.setViewportSize({ width, height: 800 });
    const firstRow = await cards.evaluateAll((items) => {
      const positions = items.map((item) => item.getBoundingClientRect().top);
      return positions.filter((top) => top === positions[0]).length;
    });
    expect(firstRow).toBe(columns);
  }

  await page.setViewportSize({ width: 320, height: 800 });
  const narrowFirst = (await first.boundingBox())!;
  const narrowSecond = (await second.boundingBox())!;
  expect(narrowSecond.y).toBeGreaterThan(narrowFirst.y);
  expect(narrowSecond.x).toBe(narrowFirst.x);
  expect(narrowSecond.x + narrowSecond.width).toBeLessThanOrEqual(320);
  expect(
    await second
      .getByRole("heading")
      .evaluate((heading) => heading.scrollWidth === heading.clientWidth),
  ).toBe(true);

  const lightSurface = await second.evaluate(
    (card) => getComputedStyle(card).backgroundColor,
  );
  // The app forces light mode, so activate the dark tokens for this check.
  await page.locator("html").evaluate((root) => root.classList.add("dark"));
  await expect(second).not.toHaveCSS("background-color", lightSurface);

  await first.getByRole("button", { name: "Open Sparring" }).focus();
  await page.keyboard.press("Tab");
  const edit = first.getByRole("button", { name: "Edit Sparring" });
  await expect(edit).toBeFocused();
  await page.keyboard.press("Enter");
  const rename = page.getByRole("dialog", { name: "Edit event" });
  const name = rename.getByRole("textbox", { name: "Event name" });
  await expect(
    rename.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await expect(name).toHaveValue("Sparring");
  await page.keyboard.press("Escape");
  await expect(rename).toHaveCount(0);
  await expect(edit).toBeFocused();

  await page.keyboard.press("Enter");
  await name.fill("Updated Sparring");
  await name.press("Enter");
  await expect(rename).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Updated Sparring" }),
  ).toBeFocused();

  const deleteAction = page.getByRole("button", { name: "Delete event" });
  await deleteAction.click();
  const deletion = page.getByRole("dialog", {
    name: "Delete Updated Sparring?",
  });
  await deletion.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteAction).toBeFocused();
  await deleteAction.press("Enter");
  await deletion.getByRole("button", { name: "Confirm deletion" }).click();
  const createAction = page.getByRole("button", { name: "Create event" });
  await expect(createAction).toBeFocused();
  await expect(
    page.getByRole("article", { name: "Updated Sparring" }),
  ).toHaveCount(0);
  await expect(second).toBeVisible();

  await page.keyboard.press("Enter");
  const creation = page.getByRole("dialog", { name: "Create event" });
  const newName = creation.getByRole("textbox", { name: "Event name" });
  await expect(newName).toHaveValue("");
  await newName.fill("Discarded event");
  await page.keyboard.press("Escape");
  await expect(creation).toHaveCount(0);
  await expect(createAction).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(newName).toHaveValue("");
  await newName.fill("Kata");
  await creation.getByRole("button", { name: "7 Judges" }).click();
  const createRequest = page.waitForRequest(
    (request) =>
      request.method() === "POST" &&
      request.url().endsWith(`/api/tournaments/${current.tournamentId}/events`),
  );
  await newName.press("Enter");
  expect((await createRequest).postDataJSON()).toEqual({
    name: "Kata",
    judgeCount: 7,
  });
  await expect(creation).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Kata" })).toBeFocused();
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
