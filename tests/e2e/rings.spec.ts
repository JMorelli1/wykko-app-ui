import {
  expect,
  simulatorURL,
  test,
  type APIRequestContext,
  type Page,
} from "./fixtures";

async function seedTournaments(request: APIRequestContext) {
  const endpoint = `${simulatorURL()}/__test/tournaments`;
  expect(
    (await request.post(endpoint, { data: { action: "reset" } })).ok(),
  ).toBe(true);
  const seeded = await request.post(endpoint, {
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

for (const { width, initialLocation } of [
  { width: 1280, initialLocation: "" },
  { width: 390, initialLocation: "North gym" },
]) {
  test(`adds and edits a tournament ring at ${width}px`, async ({
    page,
    request,
  }) => {
    await seedTournaments(request);
    await page.setViewportSize({ width, height: 844 });
    await signIn(page);
    const count = page
      .getByRole("term")
      .filter({ hasText: /^Rings$/ })
      .locator("+ dd");
    await expect(count).toHaveText("0");
    const nav = page.getByRole("navigation", { name: "Tournament navigation" });
    await nav.getByRole("link", { name: "Rings", exact: true }).click();
    await expect(page).toHaveURL(/\/rings\?tournamentId=2$/);
    await expect(
      page.getByText("No rings yet.", { exact: false }),
    ).toBeVisible();

    const add = page.getByRole("button", { name: "Add ring", exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", { name: "Add ring" });
    const field = dialog.getByRole("textbox", { name: "Ring name" });
    const locationField = dialog.getByRole("textbox", {
      name: "Location",
      exact: true,
    });
    await expect(dialog).toHaveAccessibleDescription("Current tournament");
    await expect(field).toHaveValue("");
    await expect(locationField).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(add).toBeFocused();
    await add.click();
    await field.fill("  North ring  ");
    if (initialLocation) await locationField.fill(`  ${initialLocation}  `);
    await field.press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(add).toBeFocused();
    const card = page.getByRole("article", { name: "North ring" });
    await expect(card.getByText("Unassigned", { exact: true })).toHaveAttribute(
      "data-variant",
      "inactive",
    );
    if (initialLocation) {
      await expect(card.getByRole("term")).toHaveText([
        "Location",
        "Assigned Event",
      ]);
      await expect(card.getByRole("definition")).toHaveText([
        initialLocation,
        "-",
      ]);
    } else {
      await expect(card.getByRole("term")).toHaveText(["Assigned Event"]);
      await expect(card.getByRole("definition")).toHaveText(["-"]);
    }

    await nav.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(count).toHaveText("1");
    await nav.getByRole("link", { name: "Rings", exact: true }).click();
    await card.getByRole("button", { name: "Edit ring: North ring" }).click();
    const editDialog = page.getByRole("dialog", { name: "Edit ring" });
    const editField = editDialog.getByRole("textbox", { name: "Ring name" });
    const editLocation = editDialog.getByRole("textbox", {
      name: "Location",
      exact: true,
    });
    await expect(editField).toHaveValue("North ring");
    await expect(editLocation).toHaveValue(initialLocation);
    await editField.fill("Main ring");
    await editLocation.fill("Main hall");
    await editDialog.getByRole("button", { name: "Save ring" }).click();
    await expect(editDialog).toHaveCount(0);
    const updatedCard = page.getByRole("article", { name: "Main ring" });
    const edit = updatedCard.getByRole("button", {
      name: "Edit ring: Main ring",
    });
    await expect(edit).toBeFocused();
    await expect(card).toHaveCount(0);
    await page.reload();
    await expect(
      updatedCard.getByText("Unassigned", { exact: true }),
    ).toBeVisible();
    await expect(updatedCard.getByRole("term")).toHaveText([
      "Location",
      "Assigned Event",
    ]);
    const savedLocation = updatedCard.getByText("Main hall", { exact: true });
    await expect(savedLocation).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    await edit.click();
    await expect(editLocation).toHaveValue("Main hall");
    await editLocation.clear();
    await editDialog.getByRole("button", { name: "Save ring" }).click();
    await expect(editDialog).toHaveCount(0);
    await page.reload();
    await expect(updatedCard).toBeVisible();
    await expect(updatedCard.getByRole("term")).toHaveText(["Assigned Event"]);

    await edit.click();
    await expect(editLocation).toHaveValue("");
    await expect(editDialog).toBeVisible();
    await page.evaluate(() =>
      window.history.pushState(null, "", "/rings?tournamentId=1"),
    );
    await expect(
      page.getByRole("banner").getByText("Earlier tournament", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByText("No rings yet.", { exact: false }),
    ).toBeVisible();
  });
}

test("handles an empty workspace and keeps the draft when a write fails", async ({
  page,
  request,
}) => {
  await signIn(page);
  await page.goto("/rings");
  await expect(page.getByText(/No tournaments yet/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add ring" })).toHaveCount(0);

  await seedTournaments(request);
  await page.goto("/rings?tournamentId=2");
  await page.getByRole("button", { name: "Add ring" }).click();
  const dialog = page.getByRole("dialog", { name: "Add ring" });
  const field = dialog.getByRole("textbox", { name: "Ring name" });
  const location = dialog.getByRole("textbox", {
    name: "Location",
    exact: true,
  });
  const submit = dialog.getByRole("button", { name: "Add ring" });
  await field.fill("  ");
  await submit.click();
  await expect(field).toHaveAccessibleDescription("Enter a ring name.");
  await expect(field).toBeFocused();
  await field.fill("x".repeat(256));
  await submit.click();
  await expect(field).toHaveAccessibleDescription(
    "Ring name must be at most 255 characters.",
  );
  await field.fill("Draft ring");
  await location.fill("x".repeat(256));
  await submit.click();
  await expect(location).toHaveAccessibleDescription(
    "Location must be at most 255 characters.",
  );
  await expect(location).toBeFocused();

  let writes = 0;
  let releaseWrite: () => void = () => {};
  const delayedWrite = new Promise<void>((resolve) => {
    releaseWrite = resolve;
  });
  await page.route("**/api/tournaments/2/rings", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    writes += 1;
    if (writes === 1) {
      await delayedWrite;
      return route.fulfill({
        status: 400,
        json: {
          code: "INVALID_INPUT",
          fields: [
            { field: "name", message: "The API rejected this ring name." },
            { field: "location", message: "The API rejected this location." },
          ],
        },
      });
    }
    return route.fulfill({ status: 500, json: { code: "RING_SAVE_FAILED" } });
  });

  await location.fill("Draft location");
  await submit.click();
  await expect(dialog.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await expect(field).toBeDisabled();
  await expect(location).toBeDisabled();
  await page.keyboard.press("Escape");
  await dialog.locator("form").evaluate((form) => {
    (form as HTMLFormElement).requestSubmit();
  });
  await expect(dialog).toBeVisible();
  releaseWrite();
  await expect(field).toHaveAccessibleDescription(
    "The API rejected this ring name.",
  );
  await expect(field).toHaveValue("Draft ring");
  await expect(location).toHaveAccessibleDescription(
    "The API rejected this location.",
  );
  await expect(location).toHaveValue("Draft location");
  expect(writes).toBe(1);

  await submit.click();
  await expect(dialog.getByRole("alert")).toContainText(
    "The ring could not be saved.",
  );
  await expect(field).toHaveValue("Draft ring");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
});

test("confirms ring deletion, keeps the ring on failure, and removes only the selected ring", async ({
  page,
  request,
}) => {
  await seedTournaments(request);
  await signIn(page);
  const csrf = await page.request.get("/api/auth/csrf");
  expect(csrf.ok()).toBe(true);
  const { headerName, token } = await csrf.json();
  for (const name of ["North ring", "South ring"]) {
    const response = await page.request.post("/api/tournaments/2/rings", {
      headers: { [headerName]: token },
      data: { name },
    });
    expect(response.status()).toBe(201);
  }
  await page.goto("/rings?tournamentId=2");

  let deletions = 0;
  let releaseFailure!: () => void;
  const failure = new Promise<void>((resolve) => {
    releaseFailure = resolve;
  });
  await page.route("**/api/tournaments/2/rings/1", async (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    deletions += 1;
    if (deletions > 1) return route.continue();
    await failure;
    return route.fulfill({
      status: 500,
      json: { code: "RING_DELETE_FAILED", message: "Please try again later." },
    });
  });

  const card = page.getByRole("article", { name: "North ring" });
  const otherCard = page.getByRole("article", { name: "South ring" });
  const trigger = card.getByRole("button", { name: "Delete ring: North ring" });
  const dialog = page.getByRole("dialog", { name: "Delete North ring?" });
  const confirm = dialog.getByRole("button", { name: "Confirm deletion" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await trigger.click();
  await cancel.click();
  await expect(trigger).toBeFocused();
  expect(deletions).toBe(0);

  await trigger.press("Enter");
  await confirm.click();
  await expect(
    dialog.getByRole("button", { name: "Deleting…" }),
  ).toBeDisabled();
  await expect(cancel).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  releaseFailure();
  await expect(dialog.getByRole("alert")).toContainText(
    "Please try again later.",
  );
  expect(deletions).toBe(1);

  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(card).toHaveCount(0);
  await expect(otherCard).toBeVisible();
  await expect(page.getByRole("button", { name: "Add ring" })).toBeFocused();
  await expect(page.getByText("Ring deleted.", { exact: true })).toBeVisible();
  expect(deletions).toBe(2);
  await page.reload();
  await expect(otherCard).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("rejects ring writes from a scorekeeper with a valid CSRF token", async ({
  page,
  request,
}) => {
  await seedTournaments(request);
  await signIn(page, "scorekeeper@example.com");
  const csrf = await page.request.get("/api/auth/csrf");
  expect(csrf.ok()).toBe(true);
  const { headerName, token } = await csrf.json();
  for (const [method, path] of [
    ["POST", "/api/tournaments/2/rings"],
    ["PATCH", "/api/tournaments/2/rings/1"],
    ["DELETE", "/api/tournaments/2/rings/1"],
  ]) {
    const response = await page.request.fetch(path, {
      method,
      headers: { [headerName]: token },
      data: method === "DELETE" ? undefined : { name: "Unauthorized ring" },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: "FORBIDDEN" });
  }
});

test("dismisses the last ring's deletion notice and keeps the empty state", async ({
  page,
  request,
}) => {
  await seedTournaments(request);
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto("/rings?tournamentId=2");
  await page.getByRole("button", { name: "Add ring" }).click();
  await page.getByRole("textbox", { name: "Ring name" }).fill("Only ring");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add ring" })
    .click();

  await page.getByRole("button", { name: "Delete ring: Only ring" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm deletion" })
    .click();
  const notice = page.getByText("Ring deleted.", { exact: true });
  const empty = page.getByText(/^No rings yet/);
  await expect(notice).toBeVisible();
  await expect(empty).toBeVisible();
  await page.clock.fastForward(5_000);
  await expect(notice).toHaveCount(0);
  await expect(empty).toBeVisible();
});
