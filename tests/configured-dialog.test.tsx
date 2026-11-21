import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfiguredDialog } from "@/components/ConfiguredDialog";

describe("ConfiguredDialog", () => {
  it("renders custom form content and invokes configured actions", async () => {
    const action = vi.fn();
    render(
      <ConfiguredDialog
        config={{
          title: "Custom dialog",
          onClose: vi.fn(),
          body: (
            <form>
              <label>
                Name
                <input />
              </label>
            </form>
          ),
          actions: [
            { id: "save", kind: "button", label: "Save", onClick: action },
          ],
        }}
      />,
    );
    expect(
      screen.getByRole("dialog", { name: "Custom dialog" }),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Alex");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(action).toHaveBeenCalledOnce();
  });

  it("blocks dismissal and actions while disabled, then allows dismissal", async () => {
    const close = vi.fn();
    const config = {
      title: "Delete record",
      onClose: close,
      actions: [
        {
          id: "delete",
          kind: "button" as const,
          label: "Delete",
          onClick: vi.fn(),
          pending: true,
          pendingLabel: "Deleting…",
        },
      ],
    };
    const { rerender } = render(
      <ConfiguredDialog config={{ ...config, busy: true }} />,
    );
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(close).not.toHaveBeenCalled();
    rerender(<ConfiguredDialog config={config} />);
    await userEvent.keyboard("{Escape}");
    expect(close).toHaveBeenCalledOnce();
  });
});
