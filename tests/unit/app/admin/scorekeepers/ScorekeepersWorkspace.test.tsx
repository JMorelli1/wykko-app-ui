import ScorekeepersPage from "@/app/(protected)/(admin)/scorekeepers/page";
import { ApiError } from "@/lib/api/errors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

const api = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  edit: vi.fn(),
  remove: vi.fn(),
  replacePassword: vi.fn(),
}));

vi.mock("@/lib/scorekeepers/client", async (original) => ({
  ...(await original<typeof import("@/lib/scorekeepers/client")>()),
  createScorekeeperClient: () => api,
}));

const alex = {
  id: 1,
  firstName: "Alex",
  lastName: "Rivera",
  email: "z@example.com",
  accountRole: "scorekeeper",
};
const jordan = { ...alex, id: 2, firstName: "Jordan", email: "a@example.com" };

beforeEach(() => {
  vi.resetAllMocks();
  api.list.mockResolvedValue([alex, jordan]);
  api.get.mockResolvedValue(alex);
});

function showRoster() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ScorekeepersPage />
    </QueryClientProvider>,
  );
}

async function editAlex() {
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Edit Alex Rivera",
    }),
  );
  await screen.findByDisplayValue("Alex");
  return within(screen.getByRole("dialog"));
}

test("loads the roster sorted by name and filters by account fields", async () => {
  showRoster();
  expect(screen.getByText("Loading scorekeepers…")).toBeInTheDocument();
  await screen.findByText("Alex Rivera");
  const rows = within(
    screen.getByRole("list", { name: "Scorekeeper roster" }),
  ).getAllByRole("listitem");
  expect(rows.map((row) => row.querySelector("h1")?.textContent)).toEqual([
    "Alex Rivera",
    "Jordan Rivera",
  ]);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Z@example" },
  });
  expect(screen.queryByText("Jordan Rivera")).not.toBeInTheDocument();
  expect(screen.getByText("Alex Rivera")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "missing" },
  });
  expect(
    screen.getByText("No scorekeepers match your search."),
  ).toBeInTheDocument();
});

test("preserves the roster and profile draft when deletion is canceled or fails", async () => {
  api.remove.mockRejectedValueOnce(new ApiError("REQUEST_FAILED", 500));
  showRoster();
  const edit = await editAlex();
  fireEvent.change(edit.getByLabelText("First Name"), {
    target: { value: "Unsaved name" },
  });
  fireEvent.click(edit.getByRole("button", { name: "Delete Account" }));
  let confirm = within(
    await screen.findByRole("dialog", { name: "Delete Scorekeeper?" }),
  );
  fireEvent.click(confirm.getByRole("button", { name: "Cancel" }));
  expect(await screen.findByDisplayValue("Unsaved name")).toBeInTheDocument();
  expect(api.remove).not.toHaveBeenCalled();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete Account",
    }),
  );
  confirm = within(
    await screen.findByRole("dialog", { name: "Delete Scorekeeper?" }),
  );
  fireEvent.click(confirm.getByRole("button", { name: "Delete Account" }));
  expect(
    await confirm.findByText("Could not delete scorekeeper."),
  ).toBeInTheDocument();
  expect(api.remove).toHaveBeenCalledExactlyOnceWith(alex.id);
  fireEvent.click(confirm.getByRole("button", { name: "Cancel" }));
  fireEvent.click(
    within(
      await screen.findByRole("dialog", { name: "Edit Scorekeeper" }),
    ).getByRole("button", { name: "Cancel" }),
  );
  expect(await screen.findByText("Alex Rivera")).toBeInTheDocument();
});

test("keeps edit fields on conflict and prevents repeat submissions", async () => {
  let rejectSave!: (reason: unknown) => void;
  api.edit.mockReturnValue(
    new Promise((_resolve, reject) => {
      rejectSave = reject;
    }),
  );
  showRoster();
  const edit = await editAlex();
  const email = edit.getByLabelText("Email");
  fireEvent.change(email, { target: { value: jordan.email } });
  const form = email.closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(api.edit).toHaveBeenCalledTimes(1);
  expect(edit.getByRole("button", { name: "Working…" })).toBeDisabled();
  rejectSave(new ApiError("EMAIL_EXISTS", 409));
  expect(
    await edit.findByText("An account with that email already exists."),
  ).toBeInTheDocument();
  expect(email).toHaveValue(jordan.email);
});

test("opens a blank password field and preserves profile edits after replacement", async () => {
  api.replacePassword.mockResolvedValue(undefined);
  showRoster();
  const edit = await editAlex();
  fireEvent.change(edit.getByLabelText("Last Name"), {
    target: { value: "Unsaved" },
  });
  fireEvent.click(edit.getByRole("button", { name: "Reset Password" }));
  const reset = within(
    await screen.findByRole("dialog", { name: "Reset Password" }),
  );
  const password = reset.getByLabelText("New Password");
  expect(password).toHaveValue("");
  expect(password).toHaveAttribute("type", "password");
  fireEvent.change(password, { target: { value: "replacement password" } });
  fireEvent.click(reset.getByRole("button", { name: "Replace Password" }));
  await waitFor(() =>
    expect(api.replacePassword).toHaveBeenCalledExactlyOnceWith(
      alex.id,
      "replacement password",
    ),
  );
  expect(await screen.findByDisplayValue("Unsaved")).toBeInTheDocument();
});

test("retries a failed roster request and shows the empty state", async () => {
  api.list.mockRejectedValueOnce(new ApiError("CONNECTION_ERROR"));
  api.list.mockResolvedValue([]);
  showRoster();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Could not load scorekeepers.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No scorekeepers yet.")).toBeInTheDocument();
});

test("requires a nonblank last name to create a scorekeeper", async () => {
  showRoster();
  fireEvent.click(
    await screen.findByRole("button", { name: "Add Scorekeeper" }),
  );
  const dialog = within(screen.getByRole("dialog"));
  for (const [label, value] of [
    ["First Name", "Alex"],
    ["Last Name", "   "],
    ["Email", "new@example.com"],
    ["Initial Password", "test-password"],
  ]) {
    fireEvent.change(dialog.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(dialog.getByRole("button", { name: "Create Scorekeeper" }));
  expect(await dialog.findByText("Enter a last name.")).toBeInTheDocument();
  expect(api.create).not.toHaveBeenCalled();
});

test("submits only changed fields for an account with a missing last name", async () => {
  const legacy = { ...alex, lastName: null };
  api.get.mockResolvedValue(legacy);
  api.edit.mockResolvedValue({ ...legacy, email: "updated@example.com" });
  showRoster();
  const dialog = await editAlex();
  const save = dialog.getByRole("button", { name: "Save Changes" });
  expect(save).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Email"), {
    target: { value: "updated@example.com" },
  });
  fireEvent.click(save);
  await waitFor(() =>
    expect(api.edit).toHaveBeenCalledExactlyOnceWith(alex.id, {
      email: "updated@example.com",
    }),
  );
});

test("rejects clearing a populated last name", async () => {
  showRoster();
  const dialog = await editAlex();
  fireEvent.change(dialog.getByLabelText("Last Name"), {
    target: { value: "" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Save Changes" }));
  expect(await dialog.findByText("Enter a last name.")).toBeInTheDocument();
  expect(api.edit).not.toHaveBeenCalled();
});

test("loads current details and disables account actions when it is gone", async () => {
  api.get.mockRejectedValueOnce(
    new ApiError("USER_NOT_FOUND", 404, "User account not found."),
  );
  showRoster();
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Edit Alex Rivera",
    }),
  );
  const dialog = within(screen.getByRole("dialog"));
  expect(
    await dialog.findByText("User account not found."),
  ).toBeInTheDocument();
  expect(
    dialog.queryByRole("button", { name: "Delete Account" }),
  ).not.toBeInTheDocument();
});
