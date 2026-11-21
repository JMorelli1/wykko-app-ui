import { render, screen } from "@testing-library/react";
import { type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";

// Administrator pages
import OverviewPage from "@/app/(protected)/overview/page";
import AdminLayout from "@/app/(protected)/(admin)/layout";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Scorekeeper pages (read-only view of the same tournaments).
import ScorekeeperLayout from "@/app/(protected)/(scorekeeper)/layout";

// Importing the pages must not pull in server-only code or need a real session.
vi.mock("server-only", () => ({}));
const session = vi.hoisted(() => ({ role: "scorekeeper" }));
vi.mock("@/components/PageContentStub", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ title, children }: { title: string; children?: ReactNode }) =>
      createElement("div", null, createElement("h1", null, title), children),
  };
});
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

describe("scorekeeper tournament pages are protected for scorekeepers", () => {
  test("the scorekeeper home is for scorekeepers and does not point into the administrator area", () => {
    session.role = "scorekeeper";
    render(<OverviewPage />);
    expect(protectedRole()).toBe("scorekeeper");
    expect(
      screen.getByRole("link", { name: "View tournaments" }),
    ).toHaveAttribute("href", "/myevents");
    const hrefs = screen
      .queryAllByRole("link")
      .map((link) => link.getAttribute("href") ?? "");
    expect(hrefs.filter((href) => href.startsWith("/admin"))).toEqual([]);
    expect(
      screen.queryByRole("link", { name: /create tournament/i }),
    ).toBeNull();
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

test("administrator Overview uses the administrator boundary", () => {
  session.role = "admin";
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OverviewPage />
    </QueryClientProvider>,
  );
  expect(protectedRole()).toBe("admin");
});
