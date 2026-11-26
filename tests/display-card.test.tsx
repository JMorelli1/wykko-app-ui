import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { DisplayCard } from "@/components/DisplayCard/DisplayCard";

test("renders caller-defined fields, badge, and actions under a named heading", () => {
  const onClick = vi.fn();
  render(
    <DisplayCard
      title="Volunteer roster"
      headingLevel={3}
      badge={{ label: "Accepting signups", variant: "info" }}
      fields={[
        { id: "confirmed", label: "Confirmed volunteers", value: 0 },
        { id: "location", label: "Meeting point", value: <em>Lobby</em> },
      ]}
      actions={
        <>
          <button type="button" onClick={onClick}>
            Add volunteer
          </button>
          <a href="/schedule">View schedule</a>
        </>
      }
    />,
  );

  const card = within(
    screen.getByRole("article", { name: "Volunteer roster" }),
  );
  expect(card.getByRole("heading", { level: 3 })).toHaveTextContent(
    "Volunteer roster",
  );
  expect(card.getByText("Accepting signups")).toHaveAttribute(
    "data-variant",
    "info",
  );
  expect(
    card.getByText("Confirmed volunteers", { selector: "dt" })
      .nextElementSibling,
  ).toHaveTextContent(/^0$/);
  expect(card.getByRole("emphasis")).toHaveTextContent("Lobby");
  fireEvent.click(card.getByRole("button", { name: "Add volunteer" }));
  expect(onClick).toHaveBeenCalledOnce();
  expect(card.getByRole("link", { name: "View schedule" })).toHaveAttribute(
    "href",
    "/schedule",
  );
});

test("a title-only card omits optional sections", () => {
  render(<DisplayCard title="Volunteer roster" fields={[]} />);
  const card = screen.getByRole("article", { name: "Volunteer roster" });

  expect(within(card).getByRole("heading", { level: 2 })).toBeVisible();
  expect(card.children).toHaveLength(1);
  expect(card.querySelector("[data-slot='badge']")).toBeNull();
});
