import { PageContentHeader } from "@/components/PageContentHeader";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Link from "next/link";
import { expect, test, vi } from "vitest";

test("renders the page title as a level-one heading without optional content", () => {
  render(<PageContentHeader title="Competitors" />);

  expect(
    screen.getByRole("heading", { level: 1, name: "Competitors" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(screen.queryByRole("paragraph")).not.toBeInTheDocument();
});

test("renders the supplied eyebrow and description", () => {
  render(
    <PageContentHeader
      eyebrow="TOURNAMENT SETUP"
      title="Competitors"
      description="Manage registrations for a selected tournament."
    />,
  );

  expect(screen.getByText("TOURNAMENT SETUP")).toBeInTheDocument();
  expect(
    screen.getByText("Manage registrations for a selected tournament."),
  ).toBeInTheDocument();
});

test("updates the text and actions when props change", () => {
  const view = render(
    <PageContentHeader
      eyebrow="TOURNAMENT SETUP"
      title="Competitors"
      description="Manage registrations."
      extraActions={<button type="button">Refresh roster</button>}
    />,
  );

  view.rerender(
    <PageContentHeader
      eyebrow="EVENT SETUP"
      title="Events"
      description="Manage tournament events."
      extraActions={<Link href="/events/new">Create event</Link>}
    />,
  );

  expect(screen.getByText("EVENT SETUP")).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { level: 1, name: "Events" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Manage tournament events.")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Create event" })).toHaveAttribute(
    "href",
    "/events/new",
  );
  expect(screen.queryByText("TOURNAMENT SETUP")).not.toBeInTheDocument();
  expect(screen.queryByText("Manage registrations.")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Competitors" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Refresh roster" }),
  ).not.toBeInTheDocument();

  view.rerender(<PageContentHeader title="Events" />);

  expect(screen.queryByText("EVENT SETUP")).not.toBeInTheDocument();
  expect(
    screen.queryByText("Manage tournament events."),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Create event" }),
  ).not.toBeInTheDocument();
});

test("preserves action handlers and keyboard interaction", async () => {
  const user = userEvent.setup();
  const refresh = vi.fn();
  render(
    <PageContentHeader
      title="Competitors"
      extraActions={
        <button type="button" onClick={refresh}>
          Refresh roster
        </button>
      }
    />,
  );

  await user.tab();
  expect(screen.getByRole("button", { name: "Refresh roster" })).toHaveFocus();
  await user.keyboard("{Enter}");

  expect(refresh).toHaveBeenCalledTimes(1);
});

test("preserves disabled actions", async () => {
  const user = userEvent.setup();
  const refresh = vi.fn();
  render(
    <PageContentHeader
      title="Competitors"
      extraActions={
        <button type="button" disabled onClick={refresh}>
          Refresh roster
        </button>
      }
    />,
  );

  const button = screen.getByRole("button", { name: "Refresh roster" });
  expect(button).toBeDisabled();
  await user.click(button);

  expect(refresh).not.toHaveBeenCalled();
});
