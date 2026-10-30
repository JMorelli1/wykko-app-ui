import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import DeleteCompetitorDialog from "@/components/Competitors/DeleteCompetitorDialog";
import { CompetitorApiError } from "@/lib/competitors/client";
const competitor = { registrationId: 3, firstName: "Alex", lastName: "Smith", email: "alex@example.com" };

test("identifies the competitor and explains removal of event entries and scores restriction", () => {
  render(<DeleteCompetitorDialog competitor={competitor} onConfirm={vi.fn()} onCancel={vi.fn()} />);
  expect(screen.getByRole("alertdialog")).toHaveTextContent("Delete Alex Smith?");
  expect(screen.getByText(/removes their event entries and match participation/)).toBeVisible();
  expect(screen.getByText(/scores or posted results/)).toBeVisible();
});

test("cancel never sends deletion", async () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<DeleteCompetitorDialog competitor={competitor} onConfirm={onConfirm} onCancel={onCancel} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalledOnce();
  expect(onConfirm).not.toHaveBeenCalled();
});

test("confirmation calls delete once; repeated clicks while pending are blocked", async () => {
  const onConfirm = vi.fn().mockReturnValue(new Promise(() => {}));
  render(<DeleteCompetitorDialog competitor={competitor} onConfirm={onConfirm} onCancel={vi.fn()} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Confirm deletion" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
});

test("refused deletion shows the API explanation without closing", async () => {
  const onConfirm = vi.fn().mockRejectedValue(new CompetitorApiError(409, "SCORES_POSTED", "Scores have already been posted."));
  render(<DeleteCompetitorDialog competitor={competitor} onConfirm={onConfirm} onCancel={vi.fn()} />);
  await userEvent.setup().click(screen.getByRole("button", { name: "Confirm deletion" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Scores have already been posted."));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("Delete Alex Smith?");
});
