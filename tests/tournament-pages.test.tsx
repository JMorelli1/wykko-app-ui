import { render, screen } from "@testing-library/react";
import { Children, type ReactElement, type ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import TournamentForm from "@/components/TournamentForm";

// Administrator pages
import AdminPage from "@/components/Workspace/AdminOverviewPage";
import AdminLayout from "@/app/(protected)/(admin)/layout";
import TournamentList from "@/components/TournamentList";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import TournamentsPage from "@/app/(protected)/(admin)/tournaments/page";

// Scorekeeper pages (read-only view of the same tournaments).
import ScorekeeperPage from "@/app/(protected)/scorekeeper/page";
import ScorekeeperTournamentsPage from "@/app/(protected)/scorekeeper/tournaments/page";
import ScorekeeperTournamentPage from "@/app/(protected)/scorekeeper/tournaments/[id]/page";

// Importing the pages must not pull in server-only code or need a real session.
vi.mock("server-only", () => ({}));
vi.mock("@/components/ProtectedPage", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ role, children }: { role?: string; children: ReactNode }) =>
      createElement(
        "div",
        { "data-testid": "protected", "data-role": role },
        children,
      ),
  };
});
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
      account: {
        accountRole: "scorekeeper",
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

/**
 * A page returns <ProtectedPage role="…"><Screen …props /></ProtectedPage>. Read the role and the props the
 * page hands to its screen directly, so these tests do not depend on which component the screen is
 * or on how it renders.
 */
function inspect(page: ReactNode) {
  const wrapper = page as ReactElement<{ role?: string; children?: ReactNode }>;
  const content = Children.only(wrapper.props.children) as ReactElement<
    Record<string, unknown>
  >;
  return { role: wrapper.props.role, screen: content };
}

const protectedRole = () =>
  screen.getByTestId("protected").getAttribute("data-role");

describe("administrator tournament pages are protected for administrators", () => {
  test("the list page", () => {
    expect(TournamentsPage().type).toBe(TournamentList);
    render(<AdminLayout>Administrator content</AdminLayout>);
    expect(protectedRole()).toBe("admin");
  });

  test("the administrator home links to the tournaments", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AdminPage />
      </QueryClientProvider>,
    );
    expect(protectedRole()).toBe("admin");
    expect(
      screen.getByRole("link", { name: /manage.*tournaments/i }),
    ).toHaveAttribute("href", "/tournaments?tournamentId=7");
  });
});

describe("scorekeeper tournament pages are protected for scorekeepers", () => {
  test("the list page is protected for scorekeepers", () => {
    expect(inspect(ScorekeeperTournamentsPage()).role).toBe("scorekeeper");
  });

  test("neither scorekeeper page shows the create form", async () => {
    expect(inspect(ScorekeeperTournamentsPage()).screen.type).not.toBe(
      TournamentForm,
    );
    const details = await ScorekeeperTournamentPage({
      params: Promise.resolve({ id: "12" }),
      searchParams: Promise.resolve({}),
    });
    expect(inspect(details).screen.type).not.toBe(TournamentForm);
  });

  test("the scorekeeper home is for scorekeepers and does not point into the administrator area", () => {
    render(<ScorekeeperPage />);
    expect(protectedRole()).toBe("scorekeeper");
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
      "administrator home",
      () => (
        <QueryClientProvider client={new QueryClient()}>
          <AdminPage />
        </QueryClientProvider>
      ),
      "admin",
    ],
    ["scorekeeper list", () => <ScorekeeperTournamentsPage />, "scorekeeper"],
    ["scorekeeper home", () => <ScorekeeperPage />, "scorekeeper"],
  ])("the %s page requires the %s role", (_name, page, role) => {
    render(page());
    expect(protectedRole()).toBe(role);
  });
});
