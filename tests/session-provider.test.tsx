import { ApiError } from "@/lib/api/errors";
import { useEffect } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SessionProvider } from "@/components/Session/Session.provider";
import SessionBoundary from "@/components/Session/SessionBoundary";
import { PageLayout } from "@/components/PageLayout";
import SessionRecovery from "@/components/Session/SessionRecovery";

import type { CurrentAccount } from "@/lib/auth/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/overview",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <span role="img" aria-label={alt} data-src={src} />
  ),
}));

const client = vi.hoisted(() => ({
  me: vi.fn(),
  logout: vi.fn(),
  resetCsrf: vi.fn(),
}));
vi.mock("@/lib/auth/client", () => ({
  createAuthClient: () => client,
  announceSessionChange: vi.fn(),
}));

const account: CurrentAccount = {
  id: "admin",
  firstName: "Alex",
  lastName: null,
  email: "admin@example.com",
  accountRole: "admin",
  permissions: [],
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function TestPage() {
  return (
    <PageLayout>
      <h1>Administrator</h1>
    </PageLayout>
  );
}

async function renderSession() {
  const view = render(
    <SessionProvider initialAccount={account}>
      <SessionBoundary requiredRole="admin">
        <TestPage />
      </SessionBoundary>
    </SessionProvider>,
  );
  await waitFor(() => expect(client.me).toHaveBeenCalledTimes(1));
  return view;
}

beforeEach(() => {
  vi.resetAllMocks();
  client.me.mockResolvedValue(account);
  vi.stubGlobal("BroadcastChannel", undefined);
});
afterEach(() => vi.unstubAllGlobals());

test.each(["unavailable", "forbidden"] as const)(
  "renders %s recovery without a session provider",
  (reason) => {
    render(<SessionRecovery reason={reason} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      reason === "unavailable"
        ? "Unable to check your session."
        : "Access denied.",
    );
    expect(
      screen.getByRole("button", {
        name: reason === "unavailable" ? "Try again" : "Return to workspace",
      }),
    ).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  },
);

test("a stale session response cannot restore content after a newer role change", async () => {
  await renderSession();
  const older = deferred<CurrentAccount>();
  const newer = deferred<CurrentAccount>();
  client.me
    .mockReturnValueOnce(older.promise)
    .mockReturnValueOnce(newer.promise);
  fireEvent.focus(window);
  fireEvent.focus(window);
  await act(async () =>
    newer.resolve({ ...account, accountRole: "scorekeeper" }),
  );
  expect(screen.getByRole("alert")).toHaveTextContent("Access denied.");
  expect(screen.getAllByRole("main")).toHaveLength(1);
  await act(async () => older.resolve(account));
  expect(screen.queryByRole("heading", { name: "Administrator" })).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent("Access denied.");
});

test("an in-flight session check cannot replace logout state", async () => {
  await renderSession();
  const check = deferred<CurrentAccount>();
  const logout = deferred<void>();
  client.me.mockReturnValueOnce(check.promise);
  client.logout.mockReturnValueOnce(logout.promise);
  fireEvent.focus(window);
  fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  fireEvent.focus(window);
  expect(client.me).toHaveBeenCalledTimes(2);
  await act(async () => check.reject(new ApiError("CONNECTION_ERROR")));
  expect(screen.getByRole("button", { name: "Signing out…" })).toBeDisabled();
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  await act(async () => logout.reject(new ApiError("FORBIDDEN")));
  expect(
    screen.getByRole("main").querySelector('[role="alert"]'),
  ).toHaveTextContent("Access denied.");
  expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled();
  fireEvent.focus(window);
  await waitFor(() => expect(client.me).toHaveBeenCalledTimes(3));
});

test("session recovery replaces protected content and restores it after retry", async () => {
  await renderSession();
  client.me.mockRejectedValueOnce(new ApiError("CONNECTION_ERROR"));
  fireEvent.focus(window);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to check your session.",
  );
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.queryByRole("heading", { name: "Administrator" })).toBeNull();
  const retry = deferred<CurrentAccount>();
  client.me.mockReturnValueOnce(retry.promise);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(screen.getByRole("status")).toHaveTextContent("Checking your session");
  expect(screen.getAllByRole("main")).toHaveLength(1);
  await act(async () => retry.resolve(account));
  expect(screen.getByRole("heading", { name: "Administrator" })).toBeVisible();
  expect(screen.getAllByRole("main")).toHaveLength(1);
});

test.each(["signed-out", "expired"] as const)(
  "session events cannot replace the %s redirect while logout navigation is pending",
  async (reason) => {
    const replace = vi.fn();
    vi.stubGlobal(
      "window",
      new Proxy(window, {
        get(target, property) {
          if (property === "location") return { replace };
          return Reflect.get(target, property);
        },
      }),
    );
    await renderSession();
    if (reason === "signed-out") {
      client.logout.mockResolvedValueOnce(undefined);
    } else {
      client.logout.mockRejectedValueOnce(new ApiError("UNAUTHENTICATED"));
    }
    client.me.mockRejectedValue(new ApiError("UNAUTHENTICATED"));

    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(`/login?reason=${reason}`),
    );

    // Navigation is asynchronous: the old page can still receive browser events.
    await act(async () => {
      fireEvent.focus(window);
      fireEvent(document, new Event("visibilitychange"));
      fireEvent(
        window,
        new PageTransitionEvent("pageshow", { persisted: true }),
      );
    });

    expect(replace.mock.calls).toEqual([[`/login?reason=${reason}`]]);
    expect(client.me).toHaveBeenCalledTimes(1);
  },
);

test("unmount removes event subscriptions and a late response cannot affect a new provider", async () => {
  const view = await renderSession();
  const old = deferred<CurrentAccount>();
  client.me.mockReturnValueOnce(old.promise);
  fireEvent.focus(window);
  view.unmount();
  fireEvent.focus(window);
  expect(client.me).toHaveBeenCalledTimes(2);
  client.me.mockClear();
  await renderSession();
  await act(async () =>
    old.resolve({ ...account, accountRole: "scorekeeper" }),
  );
  expect(screen.getByRole("heading", { name: "Administrator" })).toBeVisible();
});

test("changing account identity clears cached records and detaches late reads", async () => {
  const { useQueryClient } = await import("@tanstack/react-query");
  let cache!: ReturnType<typeof useQueryClient>;
  function Probe() {
    const client = useQueryClient();
    useEffect(() => {
      cache = client;
    }, [client]);
    return null;
  }
  render(
    <SessionProvider initialAccount={account}>
      <Probe />
    </SessionProvider>,
  );
  await waitFor(() => expect(client.me).toHaveBeenCalled());
  cache.setQueryData(["private-record"], "Old account data");
  const request = deferred<string>();
  const late = cache
    .fetchQuery({ queryKey: ["late-record"], queryFn: () => request.promise })
    .catch(() => undefined);
  client.me.mockResolvedValue({ ...account, id: "another-account" });
  await act(async () => {
    fireEvent.focus(window);
  });
  await waitFor(() =>
    expect(cache.getQueryData(["private-record"])).toBeUndefined(),
  );
  await act(async () => {
    request.resolve("Old late response");
    await late;
  });
  expect(cache.getQueryData(["late-record"])).toBeUndefined();
});

test("successful logout clears query data while a rejected logout retains it", async () => {
  const { useQueryClient } = await import("@tanstack/react-query");
  let cache!: ReturnType<typeof useQueryClient>;
  function Probe() {
    const client = useQueryClient();
    useEffect(() => {
      cache = client;
    }, [client]);
    return null;
  }
  render(
    <SessionProvider initialAccount={account}>
      <Probe />
      <TestPage />
    </SessionProvider>,
  );
  await waitFor(() => expect(client.me).toHaveBeenCalled());
  cache.setQueryData(["private-record"], "Current account data");
  client.logout.mockRejectedValueOnce(new ApiError("FORBIDDEN"));
  fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Sign out" })).toBeEnabled(),
  );
  expect(cache.getQueryData(["private-record"])).toBe("Current account data");
  const replace = vi.fn();
  vi.stubGlobal(
    "window",
    new Proxy(window, {
      get(target, property) {
        return property === "location"
          ? { replace }
          : Reflect.get(target, property);
      },
    }),
  );
  client.logout.mockResolvedValueOnce(undefined);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  await waitFor(() =>
    expect(replace).toHaveBeenCalledWith("/login?reason=signed-out"),
  );
  expect(cache.getQueryData(["private-record"])).toBeUndefined();
});
