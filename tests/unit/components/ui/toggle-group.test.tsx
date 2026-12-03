import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import buttonStyles from "@/components/ui/button.module.css";

test("a vertical toggle group moves focus with the up and down keys", async () => {
  const user = userEvent.setup();
  render(
    <ToggleGroup
      aria-label="View mode"
      defaultValue={["list"]}
      orientation="vertical"
      size="sm"
    >
      <ToggleGroupItem value="list">List</ToggleGroupItem>
      <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
    </ToggleGroup>,
  );
  const list = screen.getByRole("button", { name: "List" });
  const grid = screen.getByRole("button", { name: "Grid" });
  expect(grid).toHaveClass(buttonStyles.button);
  expect(grid).toHaveAttribute("data-size", "sm");
  expect(grid).toHaveAttribute("data-variant", "outline");

  await user.tab();
  expect(list).toHaveFocus();
  await user.keyboard("{ArrowDown}");
  expect(grid).toHaveFocus();
  await user.keyboard("[Space]");
  expect(grid).toHaveAttribute("aria-pressed", "true");
  expect(list).toHaveAttribute("aria-pressed", "false");
  await user.keyboard("{ArrowUp}");
  expect(list).toHaveFocus();
});
