import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, test, vi } from "vitest";
import AdminPage from "@/app/(protected)/admin/page";
import TournamentsPage from "@/app/(protected)/admin/tournaments/page";
import NewTournamentPage from "@/app/(protected)/admin/tournaments/new/page";
import TournamentPage from "@/app/(protected)/admin/tournaments/[id]/page";

// Every tournament page must sit inside ProtectedPage for the admin role: that is what sends signed-out
// visitors to /login and shows "Access denied" to other roles (covered by the session tests and e2e).
vi.mock("@/components/ProtectedPage", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ role, children }: { role?: string; children: ReactNode }) =>
      createElement("div", { "data-testid": "protected", "data-role": role }, children),
  };
});
vi.mock("@/components/PageContentStub", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ title, children }: { title: string; children?: ReactNode }) =>
      createElement("div", null, createElement("h1", null, title), children),
  };
});
vi.mock("@/components/TournamentList", async () => {
  const { createElement } = await import("react");
  return { default: () => createElement("p", null, "list screen") };
});
vi.mock("@/components/TournamentForm", async () => {
  const { createElement } = await import("react");
  return { default: () => createElement("p", null, "create screen") };
});
vi.mock("@/components/TournamentDetails", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ id, justCreated }: { id: string; justCreated?: boolean }) =>
      createElement("p", null, `details screen ${id} ${String(justCreated)}`),
  };
});
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
      createElement("a", { href, ...props }, children),
  };
});

describe("tournament pages are protected for administrators", () => {
  test("the list page", () => {
    render(<TournamentsPage />);
    expect(screen.getByTestId("protected")).toHaveAttribute("data-role", "admin");
    expect(screen.getByText("list screen")).toBeVisible();
  });

  test("the create page", () => {
    render(<NewTournamentPage />);
    expect(screen.getByTestId("protected")).toHaveAttribute("data-role", "admin");
    expect(screen.getByText("create screen")).toBeVisible();
  });

  test("the details page passes the address's id to the screen", async () => {
    render(
      await TournamentPage({
        params: Promise.resolve({ id: "12" }),
        searchParams: Promise.resolve({}),
      }),
    );
    expect(screen.getByTestId("protected")).toHaveAttribute("data-role", "admin");
    expect(screen.getByText("details screen 12 false")).toBeVisible();
  });

  test("the details page knows when the tournament was just created", async () => {
    render(
      await TournamentPage({
        params: Promise.resolve({ id: "12" }),
        searchParams: Promise.resolve({ created: "1" }),
      }),
    );
    expect(screen.getByText("details screen 12 true")).toBeVisible();
  });

  test("the administrator home links to the tournaments", () => {
    render(<AdminPage />);
    expect(screen.getByTestId("protected")).toHaveAttribute("data-role", "admin");
    expect(screen.getByRole("link", { name: "Manage tournaments" })).toHaveAttribute("href", "/admin/tournaments");
  });
});