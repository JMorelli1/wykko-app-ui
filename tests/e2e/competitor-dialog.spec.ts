import { expect, test } from "./fixtures";

for (const scenario of [
  { width: 1280, theme: "light" },
  { width: 390, theme: "dark" },
] as const) {
  test(`competitor dialog keyboard and dismissal behavior at ${scenario.width}px in ${scenario.theme} mode`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: scenario.width, height: 720 });
    const tournament = {
      tournamentId: 3,
      name: "Dialog test",
      venue: "Gym",
      startTimestamp: "2026-11-01T10:00:00Z",
    };
    const competitor = {
      tournamentId: 3,
      registrationId: 9,
      firstName: "Casey",
      lastName: "Brooks",
    };
    await page.route("**/api/tournaments", (route) =>
      route.fulfill({ json: [tournament] }),
    );
    await page.route("**/api/tournaments/3", (route) =>
      route.fulfill({ json: tournament }),
    );
    let deleted = false;
    let releaseDelete!: () => void;
    const deletion = new Promise<void>((resolve) => {
      releaseDelete = resolve;
    });
    await page.route("**/api/tournaments/3/competitors", (route) =>
      route.fulfill({ json: deleted ? [] : [competitor] }),
    );
    await page.route("**/api/tournaments/3/competitors/9", async (route) => {
      if (route.request().method() !== "DELETE")
        return route.fulfill({ json: competitor });
      await deletion;
      deleted = true;
      await route.fulfill({ status: 204 });
    });

    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto("/competitors?tournamentId=3");

    // The app currently forces light mode. Exercise the dark tokens directly.
    await page.locator("html").evaluate((root, theme) => {
      root.classList.remove("light", "dark");
      root.classList.add(theme);
    }, scenario.theme);

    const register = page.getByRole("button", {
      name: "Register Competitor",
      exact: true,
    });
    const edit = page.getByRole("button", { name: "Edit Casey Brooks" });
    await edit.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Edit competitor");
    const close = dialog.getByRole("button", { name: "Close dialog" });
    const save = dialog.getByRole("button", { name: "Save competitor" });
    const firstName = dialog.getByRole("textbox", { name: "First name" });
    await expect(firstName).toBeFocused();
    await expect(save).toBeEnabled();
    await expect(firstName).toHaveValue("Casey");
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(save).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(edit).toBeFocused();

    await register.click();
    await expect(dialog).toBeVisible();
    const lastName = dialog.getByRole("textbox", { name: "Last name" });
    await lastName.press("Enter");
    await expect(dialog.getByText("First name is required.")).toBeVisible();
    await expect(
      dialog.getByRole("textbox", { name: "First name" }),
    ).toBeFocused();
    const box = await dialog.boundingBox();
    expect(box!.x).toBeGreaterThan(0);
    expect(box!.x + box!.width).toBeLessThan(scenario.width);
    const cancelBox = await dialog
      .getByRole("button", { name: "Cancel" })
      .boundingBox();
    const submitBox = await dialog
      .getByRole("button", { name: "Register competitor" })
      .boundingBox();
    if (scenario.width === 390)
      expect(submitBox!.y).toBeGreaterThan(cancelBox!.y);
    else expect(submitBox!.y).toBe(cancelBox!.y);
    await page.mouse.click(2, 2);
    await expect(dialog).toHaveCount(0);
    await expect(register).toBeFocused();

    await page.getByRole("button", { name: "Delete Casey Brooks" }).click();
    await dialog.getByRole("button", { name: "Confirm deletion" }).click();
    await expect(
      dialog.getByRole("button", { name: "Deleting…" }),
    ).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "Close dialog" }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.mouse.click(2, 2);
    await expect(dialog).toBeVisible();
    releaseDelete();
    await expect(dialog).toHaveCount(0);
    await expect(register).toBeFocused();
    await expect(edit).toHaveCount(0);
  });
}
