import {
  test,
  expect,
  type Page,
  type BrowserContext,
  type APIRequestContext,
} from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function signIn(page: Page, email = "admin@example.com") {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function changeSession(
  context: BrowserContext,
  request: APIRequestContext,
  action: string,
) {
  const sessionId = (await context.cookies()).find(
    (cookie) => cookie.name === "SESSION",
  )?.value;
  const response = await request.post("http://127.0.0.1:8001/__test/session", {
    data: { sessionId, action },
  });
  expect(response.ok()).toBeTruthy();
}

test("redirects anonymous visits and denies unsupported proxy paths/methods", async ({
  page,
  request,
}) => {
  for (const path of [
    "/",
    "/overview",
    "/competitors",
    "/events",
    "/rings",
    "/scorekeepers",
    "/tournaments",
    "/myevents",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  expect((await request.get("/api/auth/logout")).status()).toBe(405);
  expect((await request.get("/api/auth/unknown")).status()).toBe(404);
});

test("rotates persistent HttpOnly cookies, restores identity, and deletes the cookie on logout", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await page.request.get("/api/auth/csrf");
  const before = (await context.cookies()).find(
    (cookie) => cookie.name === "SESSION",
  )!;
  expect(before.expires).toBe(-1);
  await signIn(page);
  await expect(page).toHaveURL(/\/overview$/);
  const cookies = await context.cookies();
  const session = cookies.find((cookie) => cookie.name === "SESSION")!;
  expect(session.value).not.toBe(before.value);
  expect(session.httpOnly).toBe(true);
  expect(session.sameSite).toBe("Lax");
  expect(session.path).toBe("/");
  expect(session.expires).toBeGreaterThan(Date.now() / 1000);
  expect(cookies.some((cookie) => cookie.name === "proxy-check")).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("SESSION=");
  await page.reload();
  await expect(
    page.getByLabel("Tournament Name", { exact: true }),
  ).toBeVisible();
  expect(
    (await context.cookies()).find((cookie) => cookie.name === "SESSION")!
      .expires,
  ).toBeLessThanOrEqual(session.expires);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/overview$/);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "You’re signed out" }),
  ).toBeVisible();
  expect(
    (await context.cookies()).some((cookie) => cookie.name === "SESSION"),
  ).toBe(false);
  await expect(page.getByLabel("Email", { exact: true })).toBeEmpty();
  await page.goBack();
  await expect(page).toHaveURL(/\/login/);
});

test("routes scorekeepers correctly and blocks administrator content", async ({
  page,
}) => {
  await signIn(page, "scorekeeper@example.com");
  await expect(page).toHaveURL(/\/overview$/);
  await page.goto("/events");
  await expect(
    page.getByRole("alert").filter({ hasText: "Access denied." }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Admin Events Page", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Return to workspace" }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test("restores a persistent session after closing and reopening the browser", async ({
  playwright,
}) => {
  const profile = await mkdtemp(join(tmpdir(), "wykko-session-"));
  let context: BrowserContext | undefined;
  try {
    context = await playwright.chromium.launchPersistentContext(profile, {
      baseURL: "http://localhost:3001",
    });
    await signIn(context.pages()[0]);
    await expect(context.pages()[0]).toHaveURL(/\/overview$/);
    const original = (await context.cookies()).find(
      (cookie) => cookie.name === "SESSION",
    )!;
    await context.close();
    context = await playwright.chromium.launchPersistentContext(profile, {
      baseURL: "http://localhost:3001",
    });
    await context.pages()[0].goto("/");
    await expect(context.pages()[0]).toHaveURL(/\/overview$/);
    const restored = (await context.cookies()).find(
      (cookie) => cookie.name === "SESSION",
    )!;
    expect(restored.value).toBe(original.value);
    expect(restored.expires).toBeLessThanOrEqual(original.expires);
  } finally {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
});

test("shows credential and connection errors without losing the email", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "We couldn’t sign you in.",
  );
  await expect(page.getByLabel("Password", { exact: true })).toBeEmpty();
  await page.route("**/api/auth/login", (route) => route.abort());
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Unable to connect.",
  );
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    "admin@example.com",
  );
});

test("recovers from invalid CSRF only after an explicit retry", async ({
  page,
  context,
  request,
}) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/overview$/);
  // First rejected logout initializes the client's token without ending the session.
  await changeSession(context, request, "forbidLogout");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Access denied.",
  );
  await changeSession(context, request, "allowLogout");
  await changeSession(context, request, "csrf");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Your form has been refreshed.",
  );
  await expect(page).toHaveURL(/\/overview$/);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/reason=signed-out/);
});

test("keeps login success distinct from a post-login CSRF refresh failure", async ({
  page,
}) => {
  await signIn(page, "csrf-failure@example.com");
  await expect(page.getByRole("status")).toContainText("You’re signed in.");
  await page.getByRole("button", { name: "Continue to workspace" }).click();
  await expect(page).toHaveURL(/\/overview$/);
});

test("detects expiry on focus and distinguishes an API outage", async ({
  page,
  context,
  request,
}) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/overview$/);
  await changeSession(context, request, "offline");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Unable to check your session.",
  );
  await expect(page).toHaveURL(/\/overview$/);
  await changeSession(context, request, "online");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByLabel("Tournament Name", { exact: true }),
  ).toBeVisible();
  await changeSession(context, request, "expire");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page).toHaveURL(/reason=expired/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Your session has ended.",
  );
});

test("checks the deadline while the page remains open", async ({ page }) => {
  await signIn(page, "short@example.com");
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page).toHaveURL(/reason=expired/, { timeout: 10_000 });
});

test("signs out other tabs sharing the cookie without affecting a separate browser session", async ({
  page,
  context,
  browser,
}) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/overview$/);
  const secondTab = await context.newPage();
  await secondTab.goto("/events");
  await expect(
    secondTab.getByRole("heading", { name: "Admin Events Page", exact: true }),
  ).toBeVisible();
  const separate = await browser.newContext();
  try {
    const separatePage = await separate.newPage();
    await signIn(separatePage, "scorekeeper@example.com");
    await expect(separatePage).toHaveURL(/\/overview$/);
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(secondTab).toHaveURL(/\/login/);
    await separatePage.reload();
    await expect(
      separatePage.getByRole("heading", {
        name: "Scorekeeper Overview Page",
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await separate.close();
  }
});

test("matches mobile assets, remains light, supports desktop and keyboard entry", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const logo = page.getByRole("img", { name: "RingReady" });
  await expect(logo).toBeVisible();
  await expect(logo).toHaveCSS("width", "240px");
  expect(
    await page
      .locator('img[alt=""]')
      .evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBeGreaterThan(32);
  expect(
    await page
      .locator("section")
      .evaluate((node) => getComputedStyle(node).backgroundColor),
  ).toBe("rgb(255, 255, 255)");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("login-mobile.png"),
    fullPage: true,
  });
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
  await page.keyboard.type("admin@example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type("wrong");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "We couldn’t sign you in.",
  );
  await page.screenshot({
    path: testInfo.outputPath("login-error-mobile.png"),
    fullPage: true,
  });
  await page.route("**/api/auth/login", (route) => route.abort());
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Unable to connect.",
  );
  await page.screenshot({
    path: testInfo.outputPath("login-connection-mobile.png"),
    fullPage: true,
  });
  await page.unroute("**/api/auth/login");
  await page.goto("/login?reason=signed-out");
  await expect(
    page.getByRole("heading", { name: "You’re signed out" }),
  ).toBeVisible();
  await page
    .locator('img[alt=""]')
    .evaluate((image: HTMLImageElement) => image.decode());
  await page.screenshot({
    path: testInfo.outputPath("login-signed-out-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await page
    .locator('img[alt=""]')
    .evaluate((image: HTMLImageElement) => image.decode());
  await page.screenshot({
    path: testInfo.outputPath("login-desktop.png"),
    fullPage: true,
  });
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const photo = await page.locator('img[alt=""]').boundingBox();
    const main = await page.getByRole("main").boundingBox();
    expect(photo!.x).toBe(0);
    expect(photo!.width).toBeCloseTo(width * 0.6, 0);
    expect(photo!.height).toBeGreaterThanOrEqual(900);
    expect(main!.x).toBeGreaterThanOrEqual(photo!.width);
    expect(main!.x + main!.width).toBeLessThanOrEqual(width);
    await expect(page.getByRole("contentinfo")).toBeVisible();
  }
  await page.setViewportSize({ width: 1023, height: 900 });
  expect((await page.locator('img[alt=""]').boundingBox())!.width).toBe(1023);
  expect(
    await page
      .locator("section")
      .evaluate((node) => getComputedStyle(node).borderRadius),
  ).toBe("20px");
  await page.setViewportSize({ width: 320, height: 480 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("protected overview pages have working sign-out", async ({
  page,
}, testInfo) => {
  for (const [email, role] of [
    ["admin@example.com", "admin"],
    ["scorekeeper@example.com", "scorekeeper"],
  ]) {
    await signIn(page, email);
    await expect(page).toHaveURL(/\/overview$/);
    if (role === "admin") {
      await expect(
        page.getByLabel("Tournament Name", { exact: true }),
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole("heading", {
          name: "Scorekeeper Overview Page",
          exact: true,
        }),
      ).toBeVisible();
    }
    await expect(page.locator("img")).toHaveCount(0);
    await expect(page.getByText(email, { exact: true })).toHaveCount(0);
    await expect(page.locator("time")).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath(`${role}-overview.png`),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/reason=signed-out/);
  }
});

test("protected loading, recovery, and access-denied states never show login imagery", async ({
  page,
  context,
  request,
}) => {
  await signIn(page);
  await expect(page).toHaveURL(/\/overview$/);
  await changeSession(context, request, "offline");
  // Reload exercises the server recovery path as well as the plain Suspense frame.
  await page.reload();
  // Next.js also renders a route-announcer alert outside the page's main content.
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Unable to check your session.",
  );
  await expect(page.locator("img")).toHaveCount(0);
  await changeSession(context, request, "online");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(
    page.getByLabel("Tournament Name", { exact: true }),
  ).toBeVisible();

  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/me", async (route) => {
    await held;
    await route.continue();
  });
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await expect(page.getByRole("status")).toHaveText("Checking your session…");
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.locator("img")).toHaveCount(0);
  release();
  await expect(
    page.getByLabel("Tournament Name", { exact: true }),
  ).toBeVisible();
  await page.unroute("**/api/auth/me");
  await page.goto("/myevents");
  await expect(
    page.getByRole("alert").filter({ hasText: "Access denied." }),
  ).toBeVisible();
  await expect(page.locator("img")).toHaveCount(0);
  await expect(page.getByRole("main")).toHaveCount(1);
});

for (const { email, deniedRoutes } of [
  {
    email: "scorekeeper@example.com",
    deniedRoutes: [
      ["/competitors", "Admin Competitors Page"],
      ["/events", "Admin Events Page"],
      ["/rings", "Admin Ring Page"],
      ["/scorekeepers", "Admin Scorekeepers Page"],
      ["/tournaments", "Admin Tournaments Page"],
    ],
  },
  {
    email: "admin@example.com",
    deniedRoutes: [["/myevents", "Scorekeeper My Events Page"]],
  },
]) {
  test(`excludes denied page content from HTML and RSC for ${email}`, async ({
    page,
  }) => {
    await signIn(page, email);
    await expect(page).toHaveURL(/\/overview$/);
    for (const [path, content] of deniedRoutes) {
      for (const rsc of [false, true]) {
        const headers: Record<string, string> = rsc ? { RSC: "1" } : {};
        const response = await page.request.get(path, { headers });
        expect(response.ok()).toBeTruthy();
        const body = await response.text();
        expect(body).not.toContain(content);
        expect(response.headers()["content-type"]).toContain(
          rsc ? "text/x-component" : "text/html",
        );
      }
    }
  });
}

for (const [action, message, recovery] of [
  ["offline", "Unable to check your session.", "online"],
  ["forbidSession", "Access denied.", "allowSession"],
]) {
  test(`keeps ${action} sessions on recovery screens`, async ({
    page,
    context,
    request,
  }) => {
    await signIn(page);
    await expect(page).toHaveURL(/\/overview$/);
    await changeSession(context, request, action);
    for (const path of ["/", "/overview", "/competitors", "/login"]) {
      await page.goto(path);
      await expect(page).toHaveURL(path === "/" ? "/overview" : path);
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(
        page.getByRole("alert").filter({ hasText: message }),
      ).toBeVisible();
      await expect(
        page.getByLabel("Tournament Name", { exact: true }),
      ).toHaveCount(0);
    }
    await changeSession(context, request, recovery);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page).toHaveURL(/\/overview$/);
    await expect(
      page.getByLabel("Tournament Name", { exact: true }),
    ).toBeVisible();
  });
}

for (const { email, routes } of [
  {
    email: "admin@example.com",
    routes: [
      ["/overview", "Tournament form preview", "Overview | RingReady"],
      ["/competitors", "Admin Competitors Page", "Administrator | RingReady"],
      ["/events", "Admin Events Page", "Administrator | RingReady"],
      ["/rings", "Admin Ring Page", "Administrator | RingReady"],
      ["/scorekeepers", "Admin Scorekeepers Page", "Administrator | RingReady"],
      ["/tournaments", "Admin Tournaments Page", "Administrator | RingReady"],
    ],
  },
  {
    email: "scorekeeper@example.com",
    routes: [
      ["/overview", "Scorekeeper Overview Page", "Overview | RingReady"],
      ["/myevents", "Scorekeeper My Events Page", "Scorekeeper | RingReady"],
    ],
  },
]) {
  test(`renders workspace routes and titles for ${email}`, async ({ page }) => {
    await signIn(page, email);
    await expect(page).toHaveURL(/\/overview$/);
    for (const [path, heading, title] of routes) {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expect(page).toHaveTitle(title);
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(
        page.getByRole("heading", { name: heading, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Sign out", exact: true }),
      ).toBeVisible();
      if (heading === "Tournament form preview") {
        await expect(
          page.getByRole("button", { name: "Save Tournament" }),
        ).toBeDisabled();
        await expect(
          page.getByRole("button", { name: "Cancel" }),
        ).toBeDisabled();
      }
    }
  });
}
