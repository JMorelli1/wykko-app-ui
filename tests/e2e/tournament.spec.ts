import {
  expect,
  simulatorURL,
  test,
  type APIRequestContext,
  type Page,
} from "./fixtures";

test.use({ timezoneId: "America/Chicago", locale: "en-US" });

const viewports = {
  phone: { width: 390, height: 844 },
  tablet: { width: 768, height: 1024 },
  laptop: { width: 1280, height: 800 },
} as const;

async function failNextSave(request: APIRequestContext) {
  const response = await request.post(`${simulatorURL()}/__test/tournaments`, {
    data: { action: "failNextSave" },
  });
  expect(response.ok()).toBeTruthy();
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

async function fillTournament(page: Page, name = "Sunshine Classic") {
  await page.getByLabel("Tournament Name", { exact: true }).fill(name);
  await page.getByLabel("Venue", { exact: true }).fill("Jinks Middle School");
  await page.getByLabel("Start Date", { exact: true }).fill("2026-09-12");
  await page.getByLabel("Start Time", { exact: true }).fill("10:00");
}

async function openCreationDialog(page: Page) {
  await page
    .getByRole("button", { name: "Create Tournament", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Create tournament" }),
  ).toBeVisible();
}

const saveButton = (page: Page) =>
  page
    .getByRole("dialog")
    .getByRole("button", { name: "Save Tournament", exact: true });

const savedOverview = /\/overview\?tournamentId=\d+$/;

// Next.js also renders a route-announcer alert outside the page's main content.
const alert = (page: Page) => page.getByRole("main").getByRole("alert");

const fitsScreen = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const [device, viewport] of Object.entries(viewports)) {
  test.describe(`on a ${device}`, () => {
    test.use({ viewport });

    test("an administrator creates a tournament and can reload its Overview", async ({
      page,
    }) => {
      await signIn(page);
      await expect(
        page.getByRole("heading", { name: "Let's set up your tournament" }),
      ).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await openCreationDialog(page);
      await fillTournament(page);
      await expect(
        page.getByText(/Time zone: America\/Chicago \(CDT, UTC-05:00\)/),
      ).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await saveButton(page).click();

      // The saved record is retrieved and shown, and survives a refresh.
      await expect(page).toHaveURL(savedOverview);
      await expect(
        page.getByRole("heading", { name: "Sunshine Classic", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("Jinks Middle School")).toBeVisible();
      await expect(page.getByText(/September 12, 2026/)).toBeVisible();
      expect(await fitsScreen(page)).toBe(true);
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Sunshine Classic", exact: true }),
      ).toBeVisible();
      await expect(page.getByText(/September 12, 2026/)).toBeVisible();

      // The instant the admin selected is exactly what the API stored: 10:00 at -05:00 is 15:00 UTC.
      const stored = await (await page.request.get("/api/tournaments")).json();
      expect(stored).toEqual([
        {
          tournamentId: expect.any(Number),
          name: "Sunshine Classic",
          venue: "Jinks Middle School",
          startTimestamp: "2026-09-12T15:00:00Z",
        },
      ]);

      await expect(page).toHaveURL(
        `/overview?tournamentId=${stored[0].tournamentId}`,
      );
    });
  });
}

test("another administrator sees tournaments created by the first", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await openCreationDialog(page);
  await fillTournament(page);
  await saveButton(page).click();
  await expect(page).toHaveURL(savedOverview);
  const id = new URL(page.url()).searchParams.get("tournamentId");

  const separate = await browser.newContext();
  try {
    const other = await separate.newPage();
    await signIn(other, "second-admin@example.com");
    await expect(other).toHaveURL(`/overview?tournamentId=${id}`);
    await expect(
      other.getByRole("heading", { name: "Sunshine Classic" }),
    ).toBeVisible();
    await expect(other.getByText("Jinks Middle School")).toBeVisible();
  } finally {
    await separate.close();
  }
});

test("a scorekeeper cannot see or use the tournament workflow", async ({
  page,
}) => {
  await signIn(page, "scorekeeper@example.com");
  await expect(
    page.getByText("No events are assigned to you yet."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create Tournament" }),
  ).toHaveCount(0);
  await page.goto("/events");
  await expect(alert(page)).toContainText("Access denied.");
  const csrf = await page.request.get("/api/auth/csrf");
  expect(csrf.ok()).toBe(true);
  const { headerName, token } = await csrf.json();
  const response = await page.request.post("/api/tournaments", {
    headers: { [headerName]: token },
    data: {
      name: "Unauthorized",
      venue: "Gym",
      startTimestamp: "2026-09-12T15:00:00Z",
    },
  });
  expect(response.status()).toBe(403);
  expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
});

test("signed-out visitors are sent to sign in and the API refuses them", async ({
  page,
  request,
}) => {
  for (const path of [
    "/overview",
    "/overview?tournamentId=1",
    "/myevents?tournamentId=1",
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
  await openCreationDialog(page);

  await saveButton(page).click();
  await expect(page.getByText("Enter a tournament name.")).toBeVisible();
  await expect(page.getByText("Enter a venue.")).toBeVisible();
  await expect(page.getByText("Choose a start date.")).toBeVisible();
  await expect(page.getByText("Choose a start time.")).toBeVisible();
  await expect(page).toHaveURL(/\/overview$/);

  // A time skipped when clocks move forward is explained, not silently moved.
  await fillTournament(page);
  await page.getByLabel("Start Date", { exact: true }).fill("2026-03-08");
  await page.getByLabel("Start Time", { exact: true }).fill("02:30");
  await saveButton(page).click();
  await expect(
    page.getByText(/doesn’t exist on 2026-03-08 in America\/Chicago/),
  ).toBeVisible();

  // The API fails to save: the entries stay and nothing is reported as saved.
  await page.getByLabel("Start Date", { exact: true }).fill("2026-09-12");
  await page.getByLabel("Start Time", { exact: true }).fill("10:00");
  await failNextSave(request);
  await saveButton(page).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "The tournament wasn’t saved.",
  );
  await expect(page.getByLabel("Tournament Name", { exact: true })).toHaveValue(
    "Sunshine Classic",
  );
  await expect(page.getByLabel("Venue", { exact: true })).toHaveValue(
    "Jinks Middle School",
  );
  await expect(page.getByLabel("Start Date", { exact: true })).toHaveValue(
    "2026-09-12",
  );
  await expect(page.getByLabel("Start Time", { exact: true })).toHaveValue(
    "10:00",
  );
  await expect(page).toHaveURL(/\/overview$/);
  expect(await (await page.request.get("/api/tournaments")).json()).toEqual([]);

  // Submitting the same entries again works.
  await saveButton(page).click();
  await expect(page).toHaveURL(savedOverview);
  await expect(
    page.getByRole("heading", {
      name: "Sunshine Classic",
      exact: true,
      level: 1,
    }),
  ).toBeVisible();
});

test("an administrator edits a tournament's details and they survive a reload", async ({
  page,
  request,
}) => {
  await signIn(page);
  await openCreationDialog(page);
  await fillTournament(page);
  await saveButton(page).click();
  await expect(page).toHaveURL(savedOverview);

  const editButton = page.getByRole("button", {
    name: "Edit Tournament",
    exact: true,
  });
  await editButton.click();
  const dialog = page.getByRole("dialog", { name: "Edit tournament" });
  await expect(dialog.getByLabel("Start Date", { exact: true })).toHaveValue(
    "2026-09-12",
  );
  await expect(dialog.getByLabel("Start Time", { exact: true })).toHaveValue(
    "10:00",
  );
  const save = dialog.getByRole("button", { name: "Save Changes" });
  await expect(save).toBeDisabled();

  await dialog
    .getByLabel("Tournament Name", { exact: true })
    .fill("Sunshine Fall Classic");
  await dialog.getByLabel("Venue", { exact: true }).fill("Jinks Gym");
  await dialog.getByLabel("Start Date", { exact: true }).fill("2026-09-13");
  await dialog.getByLabel("Start Time", { exact: true }).fill("09:30");

  // A failed save keeps the entries so it can be retried.
  await failNextSave(request);
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "The tournament wasn’t saved.",
  );
  await expect(dialog.getByLabel("Venue", { exact: true })).toHaveValue(
    "Jinks Gym",
  );

  await save.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editButton).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Sunshine Fall Classic", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Jinks Gym")).toBeVisible();
  await expect(page.getByText(/September 13, 2026/)).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Sunshine Fall Classic", exact: true }),
  ).toBeVisible();
  const stored = await (await page.request.get("/api/tournaments")).json();
  expect(stored).toEqual([
    {
      tournamentId: expect.any(Number),
      name: "Sunshine Fall Classic",
      venue: "Jinks Gym",
      // 09:30 at -05:00
      startTimestamp: "2026-09-13T14:30:00Z",
    },
  ]);
});

test("a connection failure while saving keeps the entries and does not report success", async ({
  page,
}) => {
  await signIn(page);
  await openCreationDialog(page);
  await fillTournament(page);
  await page.route("**/api/tournaments", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await saveButton(page).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "We couldn’t confirm the tournament was saved.",
  );
  await expect(page.getByLabel("Tournament Name", { exact: true })).toHaveValue(
    "Sunshine Classic",
  );
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByText("Tournament created.")).toHaveCount(0);
});

test("a tournament that does not exist shows a not-found message", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/overview?tournamentId=99999");
  await expect(alert(page)).toContainText(
    "Tournament or registration not found.",
  );
  await page.goto("/overview?tournamentId=not-a-number");
  await expect(alert(page)).toContainText("Invalid tournament link.");
});
