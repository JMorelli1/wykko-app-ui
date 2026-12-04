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
            ring: null,
            scorekeeperId: null,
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
  await expect(
    page.getByRole("heading", { name: "Current tournament event" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Create event" }).click();
  await expect(
    page.getByRole("dialog", { name: "Create event" }),
  ).toBeVisible();
  await page.evaluate(() =>
    window.history.pushState(null, "", "/events?tournamentId=7"),
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Earlier tournament event" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Tournament navigation" })
    .getByRole("link", { name: "Overview", exact: true })
    .click();
  await expect(page).toHaveURL("/overview?tournamentId=7");
  await expect(
    page.getByRole("heading", {
      name: "Earlier tournament",
      exact: true,
    }),
  ).toBeVisible();

  await page.route("**/api/auth/me", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), permissions: [] },
    });
  });
  await page.goto("/events");
  await expect(page).toHaveURL("/events?tournamentId=42");
  await expect(
    page.getByRole("heading", { name: "Current tournament event" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Tournament Events | RingReady");
});

test("lays out event cards across screen sizes and supports keyboard actions", async ({
  page,
}) => {
  const longName = "LongEventName".repeat(12);
  let sparring = {
    eventId: 1,
    tournamentId: current.tournamentId,
    name: "Sparring",
    judgeCount: 5,
    ring: null,
    scorekeeperId: null,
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
      const created = { ...sparring, eventId: 6, name, judgeCount };
      listedEvents = [...listedEvents, created];
      return route.fulfill({
        status: 201,
        json: created,
      });
    }
    return route.fulfill({ json: listedEvents });
  });
  await page.route(`${base}/events/1`, async (route) => {
    const method = route.request().method();
    if (method === "PATCH") {
      sparring = { ...sparring, ...route.request().postDataJSON() };
      listedEvents = listedEvents.map((event) =>
        event.eventId === sparring.eventId ? sparring : event,
      );
      await route.fulfill({ json: sparring });
    } else if (method === "DELETE") {
      listedEvents = listedEvents.filter(
        (event) => event.eventId !== sparring.eventId,
      );
      await route.fulfill({ status: 204 });
    } else {
      await route.fulfill({ json: sparring });
    }
  });
  await page.route(`${base}/events/*/entries`, (route) =>
    route.fulfill({ json: [] }),
  );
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
  const search = page.getByRole("searchbox", { name: "Search events" });
  await search.fill("  fOrM  ");
  await expect(cards).toHaveCount(1);
  await expect(page.getByRole("article", { name: "Forms" })).toBeVisible();
  await search.fill("no matching event");
  await expect(cards).toHaveCount(0);
  await expect(page.getByText("No events match your search.")).toBeVisible();
  await search.clear();
  await expect(cards).toHaveCount(5);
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

  await first.getByRole("link", { name: "Open Sparring" }).focus();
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

  await expect(page).toHaveURL("/events/1?tournamentId=42");
  await page.getByRole("link", { name: "Back to events" }).click();
  await expect(page).toHaveURL("/events?tournamentId=42");
  const deleteAction = page.getByRole("button", {
    name: "Delete Updated Sparring",
  });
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
  await expect(page).toHaveURL(/\/events\?tournamentId=42$/);
  await expect(page.getByText('Event "Kata" created.')).toBeVisible();
  await expect(
    page.getByRole("article", { name: "Kata", exact: true }),
  ).toBeVisible();
  await expect(createAction).toBeFocused();
});

test("manages an event and shows when its assignments are ready", async ({
  page,
}) => {
  const title = "TraditionalForms".repeat(9);
  const rings = [1, 2, 3].map((ringId) => ({
    ringId,
    tournamentId: earlier.tournamentId,
    name: `Ring ${ringId}`,
    location: null,
  }));
  let ringRequests = 0;
  let event = {
    eventId: 12,
    tournamentId: earlier.tournamentId,
    name: title,
    status: "SETUP",
    judgeCount: 3,
    entryCount: 1,
    ring: null as (typeof rings)[number] | null,
    scorekeeperId: null as number | null,
  };
  const otherEvent = {
    ...event,
    eventId: 13,
    name: "Sparring",
    status: "IN_PROGRESS",
    entryCount: 0,
    ring: rings[1],
  };
  const jordan = {
    registrationId: 1,
    tournamentId: earlier.tournamentId,
    firstName: "Jordan",
    lastName: "Lee",
  };
  const sam = {
    ...jordan,
    registrationId: 2,
    firstName: "Sam",
    lastName: "Rivera",
  };
  const longName = {
    ...jordan,
    registrationId: 3,
    firstName: "LongCompetitorName".repeat(5),
  };
  const longEligible = {
    ...longName,
    registrationId: 5,
    firstName: "EligibleLongName".repeat(5),
  };
  const foreignRegistration = {
    ...jordan,
    registrationId: 4,
    tournamentId: current.tournamentId,
  };
  const entries = [{ ...longName, eventEntryId: 1, eventId: event.eventId }];
  const base = `**/api/tournaments/${earlier.tournamentId}`;
  await page.route("**/api/users", (route) =>
    route.fulfill({
      json: [
        {
          id: 2,
          firstName: "Sam",
          lastName: "Keeper",
          email: "scorekeeper@example.com",
          accountRole: "scorekeeper",
          permissions: [],
          createdAt: "2026-11-23T12:00:00Z",
        },
      ],
    }),
  );
  await page.route(`${base}/events/assignScorekeeper`, (route) => {
    const { scorekeeperId } = route.request().postDataJSON();
    event = { ...event, scorekeeperId };
    return route.fulfill({ json: event });
  });
  await page.route("**/api/tournaments", (route) =>
    route.fulfill({ json: [current, earlier] }),
  );
  await page.route(base, (route) => route.fulfill({ json: earlier }));
  await page.route(`${base}/competitors`, (route) =>
    route.fulfill({
      json: [longName, jordan, sam, foreignRegistration, longEligible],
    }),
  );
  await page.route(`${base}/rings`, (route) => {
    ringRequests++;
    return route.fulfill({ json: rings });
  });
  await page.route(`${base}/events`, (route) =>
    route.fulfill({ json: [event, otherEvent] }),
  );
  await page.route(`${base}/events/12`, (route) => {
    if (route.request().method() === "PATCH")
      event = { ...event, ...route.request().postDataJSON() };
    return route.fulfill({ json: event });
  });
  await page.route(`${base}/events/12/entries`, (route) => {
    if (route.request().method() === "POST") {
      const { registrationId } = route.request().postDataJSON();
      const competitor = [sam, jordan].find(
        (row) => row.registrationId === registrationId,
      );
      expect(competitor).toBeDefined();
      const entry = {
        ...competitor!,
        eventEntryId: entries.length + 1,
        eventId: event.eventId,
      };
      entries.push(entry);
      event = { ...event, entryCount: entries.length };
      return route.fulfill({ json: entry, status: 201 });
    }
    return route.fulfill({ json: entries });
  });
  await page.route(`${base}/events/assignToRing`, (route) => {
    const { eventId, ringId } = route.request().postDataJSON();
    expect(eventId).toBe(12);
    event = { ...event, ring: rings.find((ring) => ring.ringId === ringId)! };
    return route.fulfill({ json: event });
  });
  const currentBase = `**/api/tournaments/${current.tournamentId}`;
  await page.route(currentBase, (route) => route.fulfill({ json: current }));
  await page.route(`${currentBase}/events/12`, (route) =>
    route.fulfill({ status: 404, json: { code: "EVENT_NOT_FOUND" } }),
  );

  await signIn(page);
  await page.goto("/events/12?tournamentId=7");
  const heading = page.getByRole("heading", {
    name: title,
    exact: true,
    level: 1,
  });
  const back = page.getByRole("link", { name: "Back to events" });
  const judges = page
    .locator("dl > div")
    .filter({ hasText: "Total Judge Positions" })
    .locator("dd");
  const ring = page.locator("dd").filter({
    has: page.getByRole("button", { name: /^(Assign|Update) ring$/ }),
  });
  await expect(heading).toBeFocused();
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(judges).toHaveText("3");
  await expect(ring).toContainText("Unassigned");
  await expect(page.getByText("Total competitors: 1")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Events", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("main").getByText("Earlier tournament"),
  ).toBeVisible();

  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.getByRole("main").evaluate((main) => main.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      await heading.evaluate((item) => item.scrollWidth),
    ).toBeLessThanOrEqual((await heading.boundingBox())!.width + 1);
    expect((await back.boundingBox())!.x).toBeGreaterThan(
      (await heading.boundingBox())!.x,
    );
  }
  await page.setViewportSize({ width: 320, height: 850 });

  const add = page.getByRole("button", { name: "Add competitors" });
  await add.click();
  const addDialog = page.getByRole("dialog", { name: "Add competitors" });
  expect(
    await addDialog.evaluate(
      (dialog) => dialog.scrollWidth <= dialog.clientWidth,
    ),
  ).toBe(true);
  await expect(addDialog.getByRole("checkbox")).toHaveCount(3);
  await expect(
    addDialog.getByRole("checkbox", { name: /LongCompetitorName/ }),
  ).toHaveCount(0);
  await addDialog.getByRole("checkbox", { name: /Sam Rivera/ }).check();
  await addDialog.getByRole("searchbox").fill("Jordan");
  await expect(addDialog.getByText("1 selected")).toBeVisible();
  await addDialog.getByRole("checkbox", { name: /Jordan/ }).check();
  await addDialog.getByRole("button", { name: "Add competitors" }).click();
  await expect(add).toBeFocused();
  await expect(
    page
      .getByRole("list", { name: "Event competitors" })
      .getByText("Sam Rivera"),
  ).toBeVisible();
  await expect(page.getByText("Total competitors: 3")).toBeVisible();

  expect(ringRequests).toBe(0);
  await ring.getByRole("button", { name: "Assign ring" }).click();
  const ringDialog = page.getByRole("dialog", { name: "Assign ring" });
  await expect(ringDialog.getByRole("radio", { name: "Ring 2" })).toHaveCount(
    0,
  );
  await ringDialog.getByRole("radio", { name: "Ring 1" }).check();
  await ringDialog.getByRole("button", { name: "Assign ring" }).click();
  await expect(ring).toContainText("Ring 1");
  const changeRing = page.getByRole("button", { name: "Update ring" });
  await expect(changeRing).toBeFocused();
  await changeRing.click();
  const changeDialog = page.getByRole("dialog", { name: "Change ring" });
  await expect(changeDialog.getByRole("radio", { name: "Ring 1" })).toHaveCount(
    0,
  );
  await changeDialog.getByRole("radio", { name: "Ring 3" }).check();
  await changeDialog.getByRole("button", { name: "Change ring" }).click();
  await expect(ring).toContainText("Ring 3");

  const edit = page.getByRole("button", { name: "Edit event" });
  await edit.click();
  await page.getByRole("button", { name: "5 Judges" }).click();
  await page.getByRole("button", { name: "Save event" }).click();
  await expect(judges).toHaveText("5");
  await expect(edit).toBeFocused();

  await back.click();
  await expect(page).toHaveURL("/events?tournamentId=7");
  const eventCard = page.getByRole("article", { name: title });
  await expect(eventCard.getByText("Ring 3")).toBeVisible();
  await expect(eventCard.getByText("Assignment required")).toBeVisible();
  await expect(eventCard.getByText("Setup")).toBeVisible();
  await expect(eventCard.getByText("3", { exact: true })).toBeVisible();
  await eventCard.getByRole("link", { name: `Open ${title}` }).click();
  await expect(page).toHaveURL("/events/12?tournamentId=7");
  await page.reload();
  await expect(heading).toBeVisible();
  await expect(ring).toContainText("Ring 3");
  await page.getByRole("button", { name: "Assign scorekeeper" }).click();
  const scorekeeperDialog = page.getByRole("dialog", {
    name: "Assign scorekeeper",
  });
  await scorekeeperDialog.getByRole("radio", { name: "Sam Keeper" }).check();
  await scorekeeperDialog.getByRole("button", { name: "Update" }).click();
  await expect(page.getByText("Scorekeeper assignment updated.")).toBeVisible();
  await back.click();
  await expect(eventCard.getByText("Sam Keeper")).toBeVisible();
  await expect(eventCard.getByText("Ready to start")).toBeVisible();

  await page.getByRole("link", { name: "Rings", exact: true }).click();
  await expect(page).toHaveURL("/rings?tournamentId=7");
  const ringCard = (name: string) => page.getByRole("article", { name });
  await expect(
    ringCard("Ring 1").getByText("Unassigned", { exact: true }),
  ).toBeVisible();
  await expect(
    ringCard("Ring 2").getByText("In use", { exact: true }),
  ).toBeVisible();
  await expect(
    ringCard("Ring 3").getByText("Assigned", { exact: true }),
  ).toBeVisible();
  const assignedEvent = (name: string) =>
    ringCard(name).getByRole("definition").last();
  await expect(assignedEvent("Ring 1")).toHaveText("-");
  await expect(assignedEvent("Ring 2")).toHaveText("Sparring");
  await expect(assignedEvent("Ring 3")).toHaveText(title);
  // A finished event keeps its ring for the record but frees it for reuse.
  otherEvent.status = "FINISHED";
  await page.reload();
  await expect(
    ringCard("Ring 2").getByText("Unassigned", { exact: true }),
  ).toBeVisible();
  await expect(assignedEvent("Ring 2")).toHaveText("-");

  await page.goto("/events/12?tournamentId=42");
  const eventAlert = page.getByRole("main").getByRole("alert");
  await expect(eventAlert).toContainText("Event not found.");
  await expect(back).toHaveAttribute("href", "/events?tournamentId=42");
  await page.goto("/events/012?tournamentId=7");
  await expect(eventAlert).toContainText("Invalid event link.");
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
