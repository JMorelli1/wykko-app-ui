import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { LoginForm } from "@/app/login/_components/LoginForm";

vi.mock("next/image", () => ({
  default: ({ alt, src }: { alt: string; src: string }) => (
    <span role="img" aria-label={alt} data-src={src} />
  ),
}));
afterEach(() => vi.unstubAllGlobals());

function mockApi() {
  const fetch = vi.fn(async (url: string) => {
    if (url.endsWith("/me"))
      return Response.json({ code: "UNAUTHENTICATED" }, { status: 401 });
    if (url.endsWith("/csrf"))
      return Response.json({ token: "masked", headerName: "X-CSRF-TOKEN" });
    return Response.json({ code: "INVALID_CREDENTIALS" }, { status: 401 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("renders the designed sign-in form with accessible labels and password-manager support", () => {
  mockApi();
  render(<LoginForm />);
  expect(
    screen.getByRole("heading", { name: "Welcome back" }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveAttribute(
    "autocomplete",
    "username",
  );
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  expect(screen.getByLabelText("Password")).toHaveAttribute(
    "autocomplete",
    "current-password",
  );
});

test("preserves email, clears password, and announces generic credential failures", async () => {
  mockApi();
  render(<LoginForm />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), "Alex@example.com");
  await user.type(screen.getByLabelText("Password"), "wrong-password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "We couldn’t sign you in.",
  );
  expect(screen.getByLabelText("Email")).toHaveValue("Alex@example.com");
  expect(screen.getByLabelText("Password")).toHaveValue("");
  expect(screen.getByLabelText("Password")).toHaveFocus();
});

test("rejects surrounding email whitespace instead of silently changing credentials", async () => {
  const fetch = mockApi();
  render(<LoginForm />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), " Alex@example.com ");
  await user.type(screen.getByLabelText("Password"), "password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(
    screen.getByText("Remove spaces before or after your email."),
  ).toBeInTheDocument();
  expect(fetch.mock.calls.some(([url]) => url.endsWith("/login"))).toBe(false);
});

test("distinguishes an unexpected successful response from a connection failure", async () => {
  const fetch = mockApi();
  fetch.mockImplementation(async (url: string) => {
    if (url.endsWith("/me"))
      return Response.json({ code: "UNAUTHENTICATED" }, { status: 401 });
    if (url.endsWith("/csrf"))
      return Response.json({ token: "masked", headerName: "X-CSRF-TOKEN" });
    return Response.json({ accountRole: "admin" });
  });
  render(<LoginForm />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), "Alex@example.com");
  await user.type(screen.getByLabelText("Password"), "password");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to load your account.",
  );
  expect(screen.getByRole("alert")).not.toHaveTextContent("Unable to connect.");
});

test("prevents duplicate requests while a submission is pending", async () => {
  const fetch = mockApi();
  render(<LoginForm />);
  fetch.mockImplementation(async (url: string) =>
    url.endsWith("/me")
      ? Response.json({ code: "UNAUTHENTICATED" }, { status: 401 })
      : new Promise<Response>(() => {}),
  );
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "a@example.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "password" },
  });
  const form = screen.getByRole("button", { name: "Sign in" }).closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled(),
  );
  expect(
    fetch.mock.calls.filter(([url]) => url.endsWith("/csrf")),
  ).toHaveLength(1);
});

test("shows the signed-out state with empty fields", () => {
  mockApi();
  render(<LoginForm reason="signed-out" />);
  expect(
    screen.getByRole("heading", { name: "You’re signed out" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Signed out successfully.",
  );
  expect(screen.getByLabelText("Email")).toHaveValue("");
  expect(screen.getByLabelText("Password")).toHaveValue("");
});
