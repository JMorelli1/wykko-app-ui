import { expect, test, type Page } from "./fixtures";

const tournament = {
  tournamentId: 42,
  name: "TournamentWithAnUnbrokenName".repeat(5),
  venue: "Gym",
  startTimestamp: "2026-11-01T10:00:00Z",
};

async function mockTournament(page: Page) {
  await page.route("**/api/tournaments", (route) =>
    route.fulfill({ json: [tournament] }),
  );
  await page.route("**/api/tournaments/42", (route) =>
    route.fulfill({ json: tournament }),
  );
  await page.route(
    /\/api\/tournaments\/42\/(competitors|events|rings)$/,
    (route) => route.fulfill({ json: [] }),
  );
}

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test("scorekeepers can open assigned events from My Events and old tournament links", async ({
  page,
}) => {
  await mockTournament(page);
  const ring = {
    ringId: 3,
    tournamentId: 42,
    name: "Main Ring",
    location: null,
  };
  let assignedEvent = {
    eventId: 7,
    tournamentId: tournament.tournamentId,
    name: "Traditional Forms",
    judgeCount: 3,
    ring: null as typeof ring | null,
    entryCount: 0,
    status: "SETUP",
    scorekeeperId: 2,
  };
  await page.route("**/api/tournaments/42/events", (route) =>
    route.fulfill({ json: [assignedEvent] }),
  );
  await page.route("**/api/tournaments/42/events/7", (route) =>
    route.fulfill({ json: assignedEvent }),
  );
  await page.route("**/api/tournaments/42/events/7/entries", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route("**/api/tournaments/42/events/7/available-rings", (route) =>
    route.fulfill({ json: [ring] }),
  );
  await page.route("**/api/tournaments/42/events/assignToRing", (route) => {
    expect(route.request().postDataJSON()).toEqual({ eventId: 7, ringId: 3 });
    assignedEvent = { ...assignedEvent, ring };
    return route.fulfill({ json: assignedEvent });
  });
  await signIn(page, "scorekeeper@example.com");

  await page.goto("/scorekeeper/tournaments/42?created=1");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/myevents" &&
      url.searchParams.get("tournamentId") === "42" &&
      url.searchParams.get("created") === "1",
  );
  const openEvent = page.getByRole("link", {
    name: `Open ${assignedEvent.name}`,
  });
  const card = page.getByRole("article", { name: assignedEvent.name });
  await expect(card.getByText("Assignment required")).toBeVisible();
  await card
    .getByRole("button", { name: `Assign ring for ${assignedEvent.name}` })
    .click();
  const assignRing = page.getByRole("dialog", { name: "Assign ring" });
  await assignRing.getByRole("radio", { name: "Main Ring" }).check();
  await assignRing.getByRole("button", { name: "Assign ring" }).click();
  await expect(card.getByText("Ready to start")).toBeVisible();
  await expect(card.getByText("Main Ring")).toBeVisible();
  await expect(openEvent).toBeVisible();

  await page.goto("/overview");
  await page.getByRole("link", { name: "View tournaments" }).click();
  await expect(page).toHaveURL("/myevents");
  await page.getByRole("link", { name: `Open ${tournament.name}` }).click();
  await expect(page).toHaveURL("/myevents?tournamentId=42");
  await openEvent.click();
  await expect(page).toHaveURL("/myevents/7?tournamentId=42");
  await expect(
    page.getByRole("heading", { level: 1, name: assignedEvent.name }),
  ).toBeVisible();
  await expect(
    page.getByText("No competitors in this event yet."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to my events" }).click();
  await expect(page).toHaveURL("/myevents?tournamentId=42");
  await expect(openEvent).toBeVisible();
  await openEvent.click();
  const nav = page.getByRole("navigation", { name: "Scorekeeper navigation" });
  const overview = nav.getByRole("link", { name: "Overview" });
  const myEvents = nav.getByRole("link", { name: "My Events" });
  await expect(myEvents).toHaveAttribute("aria-current", "page");
  await overview.click();
  await expect(page).toHaveURL("/overview?tournamentId=42");
  await expect(overview).toHaveAttribute("aria-current", "page");
  await myEvents.click();
  await expect(page).toHaveURL("/myevents?tournamentId=42");
  await expect(openEvent).toBeVisible();
});

test("tournament pages and Competitors share responsive header typography", async ({
  browser,
  page,
}) => {
  const scorekeeper = await browser.newPage();
  try {
    await mockTournament(page);
    await mockTournament(scorekeeper);
    await signIn(page, "admin@example.com");
    await signIn(scorekeeper, "scorekeeper@example.com");

    for (const width of [1280, 611, 610, 390]) {
      const fontSize = width <= 610 ? "24px" : "32px";
      for (const [routePage, path, title] of [
        [page, "/overview?tournamentId=42", tournament.name],
        [page, "/competitors?tournamentId=42", "Competitors"],
        [scorekeeper, "/myevents", "Tournaments"],
        [scorekeeper, "/myevents?tournamentId=42", "My Events"],
      ] as const) {
        await routePage.setViewportSize({ width, height: 800 });
        await routePage.goto(path);
        const heading = routePage.getByRole("heading", {
          level: 1,
          name: title,
        });
        await expect(heading).toHaveCSS("font-size", fontSize);
        await expect(heading).toHaveCSS("font-weight", "600");
        if (routePage === scorekeeper) {
          await expect(
            routePage.getByRole("region", { name: title, exact: true }),
          ).toContainText(title);
        }
        if (width === 390) {
          expect(
            await routePage.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          ).toBe(true);
        }
        if (path.startsWith("/competitors")) {
          const refresh = routePage.getByRole("button", {
            name: /^(Refresh roster|Refreshing roster…)$/,
          });
          await expect
            .poll(async () => {
              const [titleBox, refreshBox] = await Promise.all([
                heading.boundingBox(),
                refresh.boundingBox(),
              ]);
              if (!titleBox || !refreshBox) return false;
              return width > 610
                ? refreshBox.x > titleBox.x
                : refreshBox.y > titleBox.y + titleBox.height &&
                    Math.abs(refreshBox.x - titleBox.x) < 1;
            })
            .toBe(true);
        }
      }
    }
  } finally {
    await scorekeeper.close();
  }
});

test("shared roster controls keep their styles and focus behavior", async ({
  page,
}) => {
  await mockTournament(page);
  const competitor = {
    tournamentId: 42,
    registrationId: 9,
    firstName: "Casey",
    lastName: "Brooks",
  };
  let roster = [competitor];
  let pauseRefresh = false;
  let releaseRefresh!: () => void;
  const refreshPending = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  await page.route("**/api/tournaments/42/competitors", async (route) => {
    if (route.request().method() === "POST") {
      const registered = {
        ...competitor,
        registrationId: 10,
        firstName: "Jordan",
        lastName: "Lee",
      };
      roster = [...roster, registered];
      return route.fulfill({ status: 201, json: registered });
    }
    if (pauseRefresh) await refreshPending;
    return route.fulfill({ json: roster });
  });
  await page.route("**/api/tournaments/42/competitors/9", (route) => {
    if (route.request().method() === "DELETE") {
      roster = roster.filter((entry) => entry.registrationId !== 9);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: competitor });
  });

  await signIn(page, "admin@example.com");
  await page.goto("/competitors?tournamentId=42");
  const refresh = page.getByRole("button", { name: "Refresh roster" });
  const search = page.getByRole("textbox", { name: "Search competitors" });
  const register = page.getByRole("button", {
    name: "Register Competitor",
    exact: true,
  });
  const edit = page.getByRole("button", { name: "Edit Casey Brooks" });
  const remove = page.getByRole("button", { name: "Delete Casey Brooks" });
  const dialog = page.getByRole("dialog");

  await expect(edit).toBeVisible();
  pauseRefresh = true;
  await refresh.click();
  await expect(
    page.getByRole("button", { name: "Refreshing roster…" }),
  ).toBeDisabled();
  releaseRefresh();
  await expect(refresh).toBeEnabled();

  for (const theme of ["light", "dark"]) {
    // The application forces light mode, so exercise the dark tokens directly.
    await page.locator("html").evaluate((root, theme) => {
      root.classList.remove("light", "dark");
      root.classList.add(theme);
    }, theme);
    await search.focus();
    await expect(search).toHaveCSS("outline-width", "2px");
    await expect(search).toHaveCSS("outline-style", "solid");
    await expect(search).toHaveCSS("border-top-width", "1px");
    await search.fill("unmatched");
    await expect(edit).toHaveCount(0);
    await search.clear();
    await edit.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();
    await remove.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(remove).toBeFocused();
  }

  await register.click();
  await dialog.getByRole("textbox", { name: "First name" }).fill("Jordan");
  await dialog.getByRole("textbox", { name: "Last name" }).fill("Lee");
  await dialog.getByRole("button", { name: "Register competitor" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Competitor registered successfully.",
  );
  await expect(register).toBeFocused();
  await remove.click();
  await dialog.getByRole("button", { name: "Confirm deletion" }).click();
  await expect(remove).toHaveCount(0);
  await expect(register).toBeFocused();
});
