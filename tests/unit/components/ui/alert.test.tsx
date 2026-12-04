import { Alert } from "@/components/ui/alert";
import { act, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function advance(ms: number) {
  act(() => vi.advanceTimersByTime(ms));
}

test("announces a success in the existing status region and clears it at five seconds", () => {
  const { rerender } = render(<Alert tone="success" />);
  const status = screen.getByRole("status");
  expect(status).toBeEmptyDOMElement();
  rerender(<Alert tone="success" message="Saved." />);
  advance(4_999);
  expect(status).toHaveTextContent("Saved.");
  advance(1);
  expect(status).toBeEmptyDOMElement();
});

test("a replacement and a repeated confirmation each get a full five seconds", () => {
  const { rerender } = render(<Alert tone="success" message="Added." />);
  advance(4_000);
  rerender(<Alert tone="success" message="Saved." />);
  advance(4_999);
  expect(screen.getByText("Saved.")).toBeInTheDocument();
  rerender(<Alert tone="success" />);
  rerender(<Alert tone="success" message="Saved." />);
  advance(4_999);
  expect(screen.getByText("Saved.")).toBeInTheDocument();
  advance(1);
  expect(screen.queryByText("Saved.")).toBeNull();
});

test("keeps persistent feedback and places its retry outside the alert live region", () => {
  render(
    <>
      <Alert message="Refresh failed." action={<button>Try again</button>} />
      <Alert tone="success" message="Password replaced." autoDismiss={false} />
      <Alert
        tone="success"
        message="Saved with details."
        action={<button>Details</button>}
      />
      <Alert tone="empty" message="No rings yet." />
      <Alert tone="loading" message="Loading events…" />
    </>,
  );
  advance(10_000);
  const error = screen.getByRole("alert");
  expect(error).toHaveTextContent("Refresh failed.");
  expect(within(error).queryByRole("button")).toBeNull();
  expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  for (const message of [
    "Password replaced.",
    "Saved with details.",
    "No rings yet.",
    "Loading events…",
  ]) {
    expect(screen.getByText(message)).toBeInTheDocument();
  }
});

test("cleans up the timer on unmount under Strict Mode", () => {
  const { unmount } = render(
    <StrictMode>
      <Alert tone="success" message="Saved." />
    </StrictMode>,
  );
  expect(vi.getTimerCount()).toBe(1);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
