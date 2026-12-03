import { CommonList, CommonListItem } from "@/components/CommonList";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormEvent } from "react";
import { expect, test, vi } from "vitest";

test("renders items in order and displays caller-provided row content", () => {
  render(
    <CommonList aria-label="Tournament rings">
      <CommonListItem
        title="Ring A"
        subtitle={<em>Main floor</em>}
        avatar={
          <span role="img" aria-label="Ring A marker">
            A
          </span>
        }
        data-ring-id="1"
      />
      <CommonListItem title="Ring B" />
    </CommonList>,
  );

  const list = screen.getByRole("list", { name: "Tournament rings" });
  const items = within(list).getAllByRole("listitem");
  expect(items).toHaveLength(2);
  const [first, second] = items;
  expect(first).toHaveAttribute("data-ring-id", "1");
  expect(within(first).getByRole("heading", { name: "Ring A" })).toBeVisible();
  expect(within(first).getByRole("emphasis")).toHaveTextContent("Main floor");
  expect(
    within(first).getByRole("img", { name: "Ring A marker" }),
  ).toBeVisible();
  expect(within(second).getByRole("heading", { name: "Ring B" })).toBeVisible();
  expect(within(second).queryByRole("img")).toBeNull();
});

test("shows only the actions configured for each item", () => {
  render(
    <CommonList>
      <CommonListItem title="Ring A" onEdit={vi.fn()} />
      <CommonListItem title="Ring B" onRemove={vi.fn()} />
      <CommonListItem title="Ring C" />
    </CommonList>,
  );

  const [editOnly, removeOnly, readOnly] = screen.getAllByRole("listitem");
  expect(
    within(editOnly).getByRole("button", { name: "Edit Ring A" }),
  ).toBeVisible();
  expect(
    within(editOnly).queryByRole("button", { name: /delete|remove/i }),
  ).toBeNull();
  expect(
    within(removeOnly).getByRole("button", { name: "Delete Ring B" }),
  ).toBeVisible();
  expect(
    within(removeOnly).queryByRole("button", { name: /edit/i }),
  ).toBeNull();
  expect(within(readOnly).queryByRole("button")).toBeNull();
});

test("activates the matching row action without submitting a surrounding form", async () => {
  const user = userEvent.setup();
  const editFirst = vi.fn();
  const removeFirst = vi.fn();
  const editSecond = vi.fn();
  const removeSecond = vi.fn();
  const submit = vi.fn((event: FormEvent) => event.preventDefault());

  render(
    <form onSubmit={submit}>
      <CommonList>
        <CommonListItem
          title="Ring A"
          onEdit={editFirst}
          onRemove={removeFirst}
        />
        <CommonListItem
          title="Ring B"
          onEdit={editSecond}
          onRemove={removeSecond}
        />
      </CommonList>
    </form>,
  );

  const [first, second] = screen.getAllByRole("listitem");
  await user.tab();
  expect(within(first).getByRole("button", { name: /edit/i })).toHaveFocus();
  await user.keyboard("{Enter}");
  await user.click(
    within(second).getByRole("button", { name: /delete|remove/i }),
  );

  expect(editFirst).toHaveBeenCalledOnce();
  expect(removeSecond).toHaveBeenCalledOnce();
  expect(removeFirst).not.toHaveBeenCalled();
  expect(editSecond).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
});

test("uses a custom accessible remove label and can disable the remove button", () => {
  const onRemove = vi.fn();
  render(
    <CommonList aria-label="People">
      <CommonListItem
        title="Ava Jones"
        removeLabel="Remove"
        removeDisabled
        onRemove={onRemove}
      />
    </CommonList>,
  );
  const button = screen.getByRole("button", { name: "Remove Ava Jones" });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(onRemove).not.toHaveBeenCalled();
});
