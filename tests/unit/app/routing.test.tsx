import { redirect } from "next/navigation";
import { render, screen } from "@testing-library/react";
import { type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

import RootPage from "@/app/(protected)/page";
import { landingPath } from "@/lib/auth/types";

// Administrator pages
import AdminLayout from "@/app/(protected)/(admin)/layout";

// Scorekeeper pages (read-only view of the same tournaments).
import ScorekeeperLayout from "@/app/(protected)/(scorekeeper)/layout";

// Importing the pages must not pull in server-only code or need a real session.
vi.mock("server-only", () => ({}));
const auth = vi.hoisted(() => ({ readProtectedSession: vi.fn() }));
vi.mock("@/lib/auth/server", () => auth);
const session = vi.hoisted(() => ({ role: "scorekeeper" }));
vi.mock("@/components/Session", async () => {
  const { createElement } = await import("react");
  return {
    useSession: () => ({
      status: "ready",
      account: {
        accountRole: session.role,
        permissions: ["tournaments:read", "scores:write"],
      },
    }),
    SessionBoundary: ({
      children,
      requiredRole,
    }: {
      children: ReactNode;
      requiredRole: string;
    }) =>
      createElement(
        "div",
        { "data-testid": "protected", "data-role": requiredRole },
        children,
      ),
  };
});
vi.mock("@/components/PageLayout", () => ({
  PageLayout: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("tournamentId=7"),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({
      href,
      children,
      ...props
    }: {
      href: string;
      children?: ReactNode;
    }) => createElement("a", { href, ...props }, children),
  };
});

const protectedRole = () =>
  screen.getByTestId("protected").getAttribute("data-role");

describe("signed-in users land on their role's home page", () => {
  test.each([
    ["admin", "/overview"],
    ["scorekeeper", "/myevents"],
  ] as const)("%s lands on %s", async (role, path) => {
    expect(landingPath(role)).toBe(path);
    auth.readProtectedSession.mockResolvedValue({
      status: "authenticated",
      account: { accountRole: role },
    });
    await RootPage();
    expect(redirect).toHaveBeenCalledWith(path);
  });

  test("the root page leaves session recovery to the protected layout", async () => {
    vi.mocked(redirect).mockClear();
    auth.readProtectedSession.mockResolvedValue({ status: "unavailable" });
    expect(await RootPage()).toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("each area is wrapped for its own role only", () => {
  test.each([
    ["administrator layout", () => <AdminLayout>Content</AdminLayout>, "admin"],
    [
      "scorekeeper layout",
      () => <ScorekeeperLayout>Content</ScorekeeperLayout>,
      "scorekeeper",
    ],
  ])("the %s page requires the %s role", (_name, page, role) => {
    render(page());
    expect(protectedRole()).toBe(role);
  });
});
