import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { SelectionList } from "@/components/SelectionList/SelectionList";

const options = [
  { id: 1, label: "Sam Rivera", detail: "#101" },
  { id: 2, label: "Jordan Lopez", detail: "#102" },
];

function Single({ label }: { label: string }) {
  const [value, onChange] = useState<number | null>(null);
  return (
    <SelectionList mode="single" {...{ label, options, value, onChange }} />
  );
}

test("selects one radio per group with independent keyboard controls", async () => {
  const user = userEvent.setup();
  render(
    <>
      <Single label="First group" />
      <Single label="Second group" />
    </>,
  );
  const first = within(screen.getByRole("group", { name: "First group" }));
  const second = within(screen.getByRole("group", { name: "Second group" }));
  await user.tab();
  expect(first.getByRole("radio", { name: /Sam Rivera\s*#101/ })).toHaveFocus();
  await user.keyboard("[Space]");
  expect(first.getByRole("radio", { name: /Sam/ })).toBeChecked();
  await user.click(first.getByText("Jordan Lopez"));
  await user.click(second.getByText("Sam Rivera"));
  expect(first.getByRole("radio", { name: /Sam/ })).not.toBeChecked();
  expect(first.getByRole("radio", { name: /Jordan/ })).toBeChecked();
  expect(second.getByRole("radio", { name: /Sam/ })).toBeChecked();
});

test("preserves checked rows through search and keeps search Enter from submitting", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const onSubmit = vi.fn((event) => event.preventDefault());
  const list = (value: number[]) => (
    <form onSubmit={onSubmit}>
      <SelectionList
        mode="multiple"
        label="Competitors"
        searchLabel="Search competitors"
        {...{ value, options, onChange }}
      />
      <button type="submit">Save</button>
    </form>
  );
  const { rerender } = render(list([]));
  const sam = screen.getByRole("checkbox", { name: /Sam/ });
  await user.click(sam);
  expect(onChange).toHaveBeenLastCalledWith([1]);
  expect(sam).not.toBeChecked();
  rerender(list([1]));
  const search = screen.getByRole("searchbox");
  await user.type(search, "UNKNOWN{Enter}");
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByText("No options match your search.")).toBeVisible();
  expect(screen.getByText("1 selected")).toBeVisible();
  await user.clear(search);
  await user.type(search, " #102 ");
  await user.click(screen.getByRole("checkbox", { name: /Jordan/ }));
  expect(onChange).toHaveBeenLastCalledWith([1, 2]);
  await user.clear(search);
  await user.click(screen.getByRole("checkbox", { name: /Sam/ }));
  expect(onChange).toHaveBeenLastCalledWith([]);
});
