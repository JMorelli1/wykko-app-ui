import CompetitorsPage from "@/app/(protected)/(admin)/competitors/page";
import { Menu } from "@/components/Menu";
import { PageLayout } from "@/components/PageLayout";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/overview",
  params: new URLSearchParams(),
  session: {
    account: {
      accountRole: "admin",
      firstName: "Alex",
      email: "alex@example.com",
    },
    status: "ready",
    busy: false,
    logout: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useSearchParams: () => mocks.params,
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock("@/components/Session", () => ({
  useSession: () => mocks.session,
}));
vi.mock("@/components/Session/Session.provider", () => ({
  useSession: () => mocks.session,
}));
vi.mock("@/lib/tournaments/client", () => ({
  createTournamentClient: () => ({ list: async () => [] }),
}));
function render(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return rtlRender(node, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  mocks.pathname = "/overview";
  mocks.params = new URLSearchParams();
  mocks.session.account.accountRole = "admin";
  mocks.session.status = "ready";
  mocks.session.busy = false;
  mocks.session.logout.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const assignments = [
  {
    tournamentId: 5,
    name: "Spring Open",
    status: "ACTIVE",
    startTimestamp: "2026-04-11T14:00:00Z",
  },
  {
    tournamentId: 8,
    name: "Winter Cup",
    status: "CLOSED",
    startTimestamp: "2026-12-01T15:00:00Z",
  },
];
function assignedTo(tournaments: object[]) {
  mocks.session.account.accountRole = "scorekeeper";
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(tournaments)),
  );
}

test.each([
  ["/overview", "Overview"],
  ["/scorekeepers", "Scorekeepers"],
  ["/scorekeepers/7", "Scorekeepers"],
  ["/competitors", "Competitors"],
  ["/events/4", "Events"],
  ["/rings/2", "Rings"],
])("highlights %s as %s", (pathname, label) => {
  mocks.pathname = pathname;
  render(<Menu />);
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/overview",
    "/scorekeepers",
    "/competitors",
    "/events",
    "/rings",
  ]);
  expect(links.filter((link) => link.hasAttribute("aria-current"))).toEqual([
    screen.getByRole("link", { name: label }),
  ]);
  expect(screen.getByRole("link", { name: label })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test.each(["/admin/tournaments", "/events-other", "/tournaments/3"])(
  "does not highlight an unrelated route: %s",
  (pathname) => {
    mocks.pathname = pathname;
    render(<Menu />);
    expect(
      screen
        .getAllByRole("link")
        .some((link) => link.hasAttribute("aria-current")),
    ).toBe(false);
  },
);

test.each([
  ["admin", "checking"],
  ["admin", "unavailable"],
  ["admin", "forbidden"],
])("hides administrator navigation for %s / %s", (role, status) => {
  mocks.session.account.accountRole = role;
  mocks.session.status = status;
  render(<Menu />);
  expect(screen.getByRole("img", { name: "RingReady" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  expect(
    screen.queryByText("Tournament administration"),
  ).not.toBeInTheDocument();
});

test.each([
  ["/overview", "", "", false],
  ["/myevents", "", "", true],
  ["/myevents", "tournamentId=7", "?tournamentId=7", true],
  ["/myevents/4", "tournamentId=7", "?tournamentId=7", true],
  ["/overview", "tournamentId=bad", "", false],
])(
  "links scorekeepers to assigned work from %s with query %s",
  (pathname, params, query, active) => {
    mocks.session.account.accountRole = "scorekeeper";
    mocks.pathname = pathname;
    mocks.params = new URLSearchParams(params);
    render(<Menu />);
    const tab = screen.getByRole("link", { name: "My Events" });
    expect(tab.getAttribute("aria-current")).toBe(active ? "page" : null);
    expect(tab).toHaveAttribute("href", "/myevents" + query);
    expect(screen.queryByRole("link", { name: "Overview" })).toBeNull();
  },
);

test("shows the account email when a display name is unavailable", () => {
  const previous = mocks.session.account.firstName;
  try {
    mocks.session.account.firstName = "";
    render(<Menu />);
    expect(
      screen.getByRole("button", { name: "Account menu for alex@example.com" }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  } finally {
    mocks.session.account.firstName = previous;
  }
});
test("lists the account details in the account menu", () => {
  render(<Menu />);
  const trigger = screen.getByRole("button", { name: /Account menu/ });
  fireEvent.click(trigger);
  const panel = document.getElementById(
    trigger.getAttribute("aria-controls")!,
  )!;
  expect(within(panel).getByText("alex@example.com")).toBeInTheDocument();
  expect(within(panel).getByText("Administrator")).toBeInTheDocument();
});
test("signs out and prevents another click while busy", () => {
  const view = render(<Menu />);
  fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(mocks.session.logout).toHaveBeenCalledTimes(1);
  mocks.session.busy = true;
  view.rerender(<Menu />);
  if (!screen.queryByRole("button", { name: "Signing out…" }))
    fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  const button = screen.getByRole("button", { name: "Signing out…" });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(mocks.session.logout).toHaveBeenCalledTimes(1);
});

test("renders one shared header around the competitor workspace", async () => {
  render(
    <PageLayout>
      <CompetitorsPage />
    </PageLayout>,
  );
  await screen.findByText(/No tournaments yet/);
  expect(screen.getAllByRole("banner")).toHaveLength(1);
  expect(screen.getAllByRole("img", { name: "RingReady" })).toHaveLength(1);
  expect(
    screen.getAllByRole("navigation", { name: "Tournament navigation" }),
  ).toHaveLength(1);
  expect(
    screen.getByRole("heading", { name: "Competitors" }),
  ).toBeInTheDocument();
});

test("showMenu=false hides the shared header", () => {
  render(<PageLayout showMenu={false}>Page content</PageLayout>);
  expect(screen.getByText("Page content")).toBeInTheDocument();
  expect(screen.queryByRole("banner")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Sign out" }),
  ).not.toBeInTheDocument();
});

test("carries tournament identity and unrelated parameters through navigation", () => {
  mocks.params = new URLSearchParams("tournamentId=7&view=compact");
  render(<Menu />);
  for (const link of screen.getAllByRole("link")) {
    const url = new URL(link.getAttribute("href")!, "http://localhost");
    expect(url.searchParams.get("tournamentId")).toBe("7");
    expect(url.searchParams.get("view")).toBe("compact");
  }
});

test("links from Events back to the selected tournament Overview", () => {
  mocks.pathname = "/events";
  mocks.params = new URLSearchParams("tournamentId=7");
  render(<Menu />);
  expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
    "href",
    "/overview?tournamentId=7",
  );
});

test("admins open Manage tournaments from the account menu", async () => {
  render(<Menu />);
  fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  fireEvent.click(screen.getByRole("button", { name: "Manage tournaments" }));
  expect(
    await screen.findByRole("dialog", { name: "Manage tournaments" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Sign out" }),
  ).not.toBeInTheDocument();
});

test("scorekeepers do not see Manage tournaments", () => {
  mocks.session.account.accountRole = "scorekeeper";
  render(<Menu />);
  fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Manage tournaments" }),
  ).not.toBeInTheDocument();
});

test("scorekeepers switch tournaments from the account menu", async () => {
  assignedTo(assignments);
  mocks.pathname = "/myevents";
  mocks.params = new URLSearchParams("tournamentId=8");
  render(<Menu />);
  const trigger = screen.getByRole("button", { name: /Account menu/ });
  fireEvent.click(trigger);
  fireEvent.click(
    await screen.findByRole("button", { name: "Switch tournament" }),
  );
  const dialog = within(
    await screen.findByRole("dialog", { name: "Switch tournament" }),
  );
  const links = await dialog.findAllByRole("link");
  expect(links.map((link) => link.textContent)).toEqual([
    "Spring Open",
    "Winter Cup",
  ]);
  expect(links[0]).toHaveAttribute("href", "/myevents?tournamentId=5");
  expect(links[1]).toHaveAttribute("aria-current", "true");
  expect(dialog.getByText("Viewing")).toBeVisible();
  expect(dialog.getByText("Active")).toBeVisible();
  expect(dialog.getAllByRole("button").map((b) => b.textContent)).toEqual(
    expect.not.arrayContaining(["Make active", "Export results"]),
  );
  fireEvent.click(dialog.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("scorekeepers with one assignment have nothing to switch to", async () => {
  assignedTo(assignments.slice(0, 1));
  render(<Menu />);
  fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  await screen.findByRole("button", { name: "Sign out" });
  expect(
    screen.queryByRole("button", { name: "Switch tournament" }),
  ).toBeNull();
});

test("admins do not see Switch tournament", () => {
  render(<Menu />);
  fireEvent.click(screen.getByRole("button", { name: /Account menu/ }));
  expect(
    screen.queryByRole("button", { name: "Switch tournament" }),
  ).toBeNull();
});
