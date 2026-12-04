import { Button } from "@/components/ui/button";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

test("enabled button calls its action", () => {
  const onClick = vi.fn();

  render(<Button onClick={onClick}>Save</Button>);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(onClick).toHaveBeenCalledTimes(1);
});

test("disabled button does not call its action", () => {
  const onClick = vi.fn();

  render(
    <Button disabled onClick={onClick}>
      Save
    </Button>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  expect(onClick).not.toHaveBeenCalled();
});
