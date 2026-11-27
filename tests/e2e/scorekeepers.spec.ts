import { expect, test } from "./fixtures";

for (const width of [390, 768, 1280]) {
  test(`scorekeeper dialogs fit and support keyboard dismissal at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 680 });
    const account = {
      id: 1,
      firstName: "Alex",
      lastName: "Rivera",
      email: "alex@example.com",
      accountRole: "scorekeeper",
    };
    let deletes = 0;
    await page.route("**/api/scorekeepers", (route) =>
      route.fulfill({ json: [account] }),
    );
    await page.route("**/api/scorekeepers/1", (route) => {
      if (route.request().method() === "DELETE") {
        deletes += 1;
        return route.fulfill({ status: 500, json: { message: "Try again." } });
      }
      return route.fulfill({ json: account });
    });

    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
    await page.getByLabel("Password", { exact: true }).fill("test-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto("/scorekeepers");

    const add = page.getByRole("button", { name: "Add Scorekeeper" });
    await add.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toHaveAccessibleName("Create Scorekeeper");
    await expect(dialog.getByLabel("Initial Password")).toHaveAttribute(
      "type",
      "password",
    );
    const bounds = await dialog.boundingBox();
    expect(bounds?.x).toBeGreaterThanOrEqual(0);
    expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(width);
    expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeLessThanOrEqual(680);
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();

    await page
      .getByRole("button", { name: "Edit scorekeeper: Alex Rivera" })
      .click();
    await expect(dialog.getByLabel("Email")).toHaveValue(account.email);
    await dialog.getByRole("button", { name: "Reset Password" }).click();
    await expect(dialog.getByLabel("New Password")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog.getByLabel("Email")).toHaveValue(account.email);
    await dialog.getByRole("button", { name: "Delete Account" }).click();
    await expect(dialog).toHaveAccessibleName("Delete Scorekeeper?");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(deletes).toBe(0);
    await dialog.getByRole("button", { name: "Delete Account" }).click();
    await dialog.getByRole("button", { name: "Delete Account" }).click();
    await expect(
      dialog.getByText("Could not delete scorekeeper."),
    ).toBeVisible();
    expect(deletes).toBe(1);
  });
}

test("manages a scorekeeper through the users API proxy", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/scorekeepers");

  await expect(page.getByText("No scorekeepers yet.")).toBeVisible();
  await page.getByRole("button", { name: "Add Scorekeeper" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First Name").fill("Casey");
  await dialog.getByLabel("Last Name").fill("Rivera");
  await dialog.getByLabel("Email").fill("casey@example.com");
  await dialog.getByLabel("Initial Password").fill("initial password");
  await dialog.getByRole("button", { name: "Create Scorekeeper" }).click();
  await expect(page.getByText("Scorekeeper created.")).toBeVisible();

  const edit = page.getByRole("button", {
    name: "Edit scorekeeper: Casey Rivera",
  });
  await edit.click();
  await expect(dialog.getByLabel("Email")).toHaveValue("casey@example.com");
  await dialog.getByLabel("Email").fill("casey.rivera@example.com");
  await dialog.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("casey.rivera@example.com")).toBeVisible();

  await edit.click();
  await expect(dialog.getByLabel("Email")).toHaveValue(
    "casey.rivera@example.com",
  );
  await dialog.getByRole("button", { name: "Reset Password" }).click();
  await dialog.getByLabel("New Password").fill("replacement password");
  await dialog.getByRole("button", { name: "Replace Password" }).click();
  await expect(
    dialog.getByText("Password replaced. The scorekeeper must sign in again."),
  ).toBeVisible();

  await dialog.getByRole("button", { name: "Delete Account" }).click();
  await expect(dialog).toHaveAccessibleName("Delete Scorekeeper?");
  await dialog.getByRole("button", { name: "Delete Account" }).click();
  await expect(page.getByText("Scorekeeper deleted.")).toBeVisible();
  await expect(page.getByText("No scorekeepers yet.")).toBeVisible();
});
