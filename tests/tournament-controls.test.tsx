import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

describe("shared tournament controls", () => {
  test("fields have labels and accept input changes", () => {
    render(
      <>
        <FormField id="name" label="Tournament Name" required />
        <FormField id="date" label="Start Date" type="date" required />
        <FormField id="time" label="Start Time" type="time" required />
      </>,
    );

    const name = screen.getByLabelText("Tournament Name");
    const date = screen.getByLabelText("Start Date");
    const time = screen.getByLabelText("Start Time");

    fireEvent.change(name, { target: { value: "Fall Classic" } });
    fireEvent.change(date, { target: { value: "2026-11-15" } });
    fireEvent.change(time, { target: { value: "10:30" } });

    expect(name).toHaveValue("Fall Classic");
    expect(date).toHaveValue("2026-11-15");
    expect(time).toHaveValue("10:30");
  });

  test("required indicators and errors appear", () => {
    render(
      <FormField
        id="venue"
        label="Venue"
        required
        error="Venue is required."
      />,
    );

    expect(screen.getByText("*")).toBeInTheDocument();
    expect(screen.getByText("Venue is required.")).toBeInTheDocument();
  });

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
});
