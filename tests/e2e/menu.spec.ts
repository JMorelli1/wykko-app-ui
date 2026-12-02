import { expect, test } from "./fixtures";

test("mobile tournament navigation centers the selected tab where it can", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview(?:\?|$)/);

  const account = page.getByRole("button", { name: /Account menu for/ });
  await expect(account.getByText("admin@example.com")).toBeHidden();
  await account.click();
  const panel = page.locator(
    `[id="${await account.getAttribute("aria-controls")}"]`,
  );
  await expect(panel.getByText("admin@example.com")).toBeVisible();
  await page.keyboard.press("Escape");

  const menu = page.getByRole("navigation", { name: "Tournament navigation" });
  const competitors = menu.getByRole("link", { name: "Competitors" });
  await competitors.click();
  await expect(competitors).toHaveAttribute("aria-current", "page");
  await expect
    .poll(() =>
      competitors.evaluate((tab) => {
        const nav = tab.closest("nav")!;
        const menuCenter =
          nav.getBoundingClientRect().left + nav.clientWidth / 2;
        const bounds = tab.getBoundingClientRect();
        return Math.abs(menuCenter - (bounds.left + bounds.width / 2));
      }),
    )
    .toBeLessThan(2);

  const rings = menu.getByRole("link", { name: "Rings" });
  await rings.click();
  await expect(rings).toHaveAttribute("aria-current", "page");
  await expect
    .poll(() =>
      menu.evaluate((nav) =>
        Math.abs(nav.scrollWidth - nav.clientWidth - nav.scrollLeft),
      ),
    )
    .toBeLessThan(2);
});

test("account menu applies and remembers the selected theme", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill("scorekeeper@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/myevents");
  const trigger = page.getByRole("button", {
    name: /Account menu for Alex Morgan/,
  });
  await trigger.click();
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await trigger.click();
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("system");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveClass(/light/);
});
