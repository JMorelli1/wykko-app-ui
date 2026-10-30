import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import CompetitorForm from "@/components/Competitors/CompetitorForm";
import { CompetitorApiError } from "@/lib/competitors/client";

test("rejects blank names and invalid or missing email without submitting", async () => {
  const onSave = vi.fn();
  render(<CompetitorForm onSave={onSave} onCancel={vi.fn()} />);
  fireEvent.submit(screen.getByRole("button", { name: "Save registration" }).closest("form")!);
  expect(screen.getByText("First name is required.")).toBeInTheDocument();
  expect(screen.getByText("Last name is required.")).toBeInTheDocument();
  expect(screen.getByText("Email is required.")).toBeInTheDocument();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("First name"), "   ");
  await user.type(screen.getByLabelText("Last name"), "Smith");
  await user.type(screen.getByLabelText("Email"), "not-email");
  await user.click(screen.getByRole("button", { name: "Save registration" }));
  expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();
});

test("submits a walk-in registration with validated values", async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<CompetitorForm onSave={onSave} onCancel={vi.fn()} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("First name"), "Alex");
  await user.type(screen.getByLabelText("Last name"), "Smith");
  await user.type(screen.getByLabelText("Email"), "alex@example.com");
  await user.click(screen.getByRole("button", { name: "Save registration" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({
    firstName: "Alex", lastName: "Smith", email: "alex@example.com",
  }));
});

test("edit starts from saved values, cancel performs no write", async () => {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(<CompetitorForm initial={{ firstName: "Alex", lastName: "Smith", email: "saved@example.com" }} onSave={onSave} onCancel={onCancel} />);
  expect(screen.getByLabelText("Email")).toHaveValue("saved@example.com");
  await userEvent.setup().click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onSave).not.toHaveBeenCalled();
});

test("failed save preserves input and displays API field errors", async () => {
  const onSave = vi.fn().mockRejectedValue(new CompetitorApiError(400, "INVALID_INPUT", "Fix the highlighted fields.", { email: "Email already registered." }));
  render(<CompetitorForm onSave={onSave} onCancel={vi.fn()} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("First name"), "Alex");
  await user.type(screen.getByLabelText("Last name"), "Smith");
  await user.type(screen.getByLabelText("Email"), "alex@example.com");
  await user.click(screen.getByRole("button", { name: "Save registration" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Fix the highlighted fields.");
  expect(screen.getByText("Email already registered.")).toBeInTheDocument();
  expect(screen.getByLabelText("Email")).toHaveValue("alex@example.com");
});

test("cannot submit twice while a save is pending", async () => {
  const onSave = vi.fn().mockReturnValue(new Promise(() => {}));
  render(<CompetitorForm initial={{ firstName: "Alex", lastName: "Smith", email: "alex@example.com" }} onSave={onSave} onCancel={vi.fn()} />);
  const form = screen.getByRole("button", { name: "Save registration" }).closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
});
