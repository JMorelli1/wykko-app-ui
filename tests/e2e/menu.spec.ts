import { expect, test } from "@playwright/test";

test("mobile tournament navigation centers the selected tab where it can", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/overview(?:\?|$)/);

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
