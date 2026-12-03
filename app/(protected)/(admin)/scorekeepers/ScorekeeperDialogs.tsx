import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ConfiguredDialog } from "@/components/ConfiguredDialog";
import type {
  DialogAction,
  DialogControls,
} from "@/components/ConfiguredDialog/ConfiguredDialog.types";
import { Alert } from "@/components/ui/alert";
import { FormField } from "@/components/ui/form-field";
import { FormLayout } from "@/components/ui/form-layout";
import { ApiError } from "@/lib/api/errors";
import { useForm } from "@/lib/forms/useForm";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  scorekeeperKeys,
  scorekeeperName,
  type createScorekeeperClient,
  type Profile,
  type Scorekeeper,
} from "@/lib/scorekeepers/client";

type DialogProps = DialogControls & {
  api: ReturnType<typeof createScorekeeperClient>;
  selection: "create" | number;
  onSaved: (account: Scorekeeper, created: boolean) => Promise<void>;
  onDeleted: (id: number) => Promise<void>;
};

const emailSchema = z.email();
const profileFields = [
  {
    name: "firstName",
    label: "First Name",
    autoComplete: "given-name",
    required: true,
  },
  {
    name: "lastName",
    label: "Last Name",
    autoComplete: "family-name",
    required: true,
  },
  {
    name: "email",
    label: "Email",
    autoComplete: "email",
    required: true,
    type: "email",
  },
] as const;
type ProfileDraft = Profile & { initialPassword: string };

function changedProfile(initial: Profile, draft: Profile): Partial<Profile> {
  const changes: Partial<Profile> = {};
  for (const { name } of profileFields) {
    if (draft[name] !== initial[name]) changes[name] = draft[name];
  }
  return changes;
}

function passwordError(password: string) {
  if (!password.trim()) return "Enter a password.";
  if (password.includes("\0") || new TextEncoder().encode(password).length > 72)
    return "Enter a password of at most 72 UTF-8 bytes without null characters.";
}

function saveError<Field extends string>(
  failure: unknown,
  fields: readonly Field[],
) {
  if (redirectIfSignedOut(failure)) return;
  const errors: Partial<Record<Field, string>> = {};
  if (failure instanceof ApiError) {
    for (const issue of failure.fields) {
      const field = fields.find((name) => name === issue.field);
      if (field && !errors[field]) errors[field] = issue.message;
    }
    if (failure.code === "EMAIL_EXISTS") {
      const email = fields.find((field) => field === "email");
      if (email) errors[email] = "An account with that email already exists.";
    }
    if (Object.keys(errors).length > 0) return { errors };
  }
  return {
    error:
      failure instanceof Error
        ? failure.message
        : "The request failed. Try again.",
  };
}

function cancel(onClose: () => void): DialogAction {
  return {
    id: "cancel",
    kind: "button",
    label: "Cancel",
    variant: "outline",
    onClick: onClose,
  };
}

function submitAction(
  label: string,
  form: { id: string; saving: boolean },
  variant: "default" | "destructive" = "default",
): DialogAction {
  return {
    id: "submit",
    kind: "submit",
    label,
    formId: form.id,
    variant,
    pending: form.saving,
    pendingLabel: "Working…",
  };
}

export function ScorekeeperDialogs(props: DialogProps) {
  return props.selection === "create" ? (
    <ProfileDialog {...props} />
  ) : (
    <LoadAccountDialog {...props} id={props.selection} />
  );
}

function LoadAccountDialog({ id, ...props }: DialogProps & { id: number }) {
  const detail = useQuery({
    queryKey: scorekeeperKeys.detail(id),
    queryFn: () =>
      props.api.get(id).catch((error: unknown) => {
        redirectIfSignedOut(error);
        throw error;
      }),
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
  const { onClose, finalFocus } = props;

  if (detail.data && detail.isFetchedAfterMount && !detail.isError) {
    return <ProfileDialog {...props} account={detail.data} />;
  }

  const missing =
    detail.error instanceof ApiError && detail.error.status === 404;
  return (
    <ConfiguredDialog
      config={{
        title: "Edit Scorekeeper",
        body: detail.isFetching && (
          <Alert tone="loading" message="Loading scorekeeper…" />
        ),
        feedback: detail.isError && (
          <Alert
            title="Could not load scorekeeper."
            message={detail.error.message}
          />
        ),
        actions: [
          ...(detail.isError && !missing
            ? [
                {
                  id: "retry",
                  kind: "button" as const,
                  label: "Try again",
                  onClick: () => void detail.refetch(),
                },
              ]
            : []),
          cancel(onClose),
        ],
        onClose,
        finalFocus,
      }}
    />
  );
}

function ProfileDialog({
  api,
  account,
  onSaved,
  onDeleted,
  onClose,
  finalFocus,
}: DialogProps & { account?: Scorekeeper }) {
  const [mode, setMode] = useState<"profile" | "password" | "delete">(
    "profile",
  );
  const [notice, setNotice] = useState("");
  const initialProfile: Profile = {
    firstName: account?.firstName ?? "",
    lastName: account?.lastName ?? "",
    email: account?.email ?? "",
  };
  const form = useForm<ProfileDraft, string>({
    initialValues: { ...initialProfile, initialPassword: "" },
    clearErrorOnChange: true,
    validate(values) {
      const { firstName, lastName, email } = account
        ? changedProfile(initialProfile, values)
        : values;
      return {
        firstName:
          firstName !== undefined && !firstName.trim()
            ? "Enter a first name."
            : undefined,
        lastName:
          lastName !== undefined && !lastName.trim()
            ? "Enter a last name."
            : undefined,
        email:
          email !== undefined && !emailSchema.safeParse(email).success
            ? "Enter a valid email address."
            : undefined,
        initialPassword: account
          ? undefined
          : passwordError(values.initialPassword),
      };
    },
    async onSave({ initialPassword, ...profile }) {
      if (account) {
        const changes = changedProfile(initialProfile, profile);
        if (Object.keys(changes).length === 0) return;
        await onSaved(await api.edit(account.id, changes), false);
      } else {
        await onSaved(await api.create(profile, initialPassword), true);
      }
    },
    onSaveError: (error) =>
      saveError(error, ["firstName", "lastName", "email", "initialPassword"]),
  });

  function back() {
    setMode("profile");
  }

  if (account && mode === "password") {
    return (
      <PasswordDialog
        account={account}
        api={api}
        onClose={back}
        onReplaced={() => {
          setNotice("Password replaced. The scorekeeper must sign in again.");
          back();
        }}
      />
    );
  }
  if (account && mode === "delete") {
    return (
      <DeleteDialog
        account={account}
        api={api}
        onClose={back}
        onDeleted={onDeleted}
        finalFocus={finalFocus}
      />
    );
  }

  return (
    <ConfiguredDialog
      config={{
        title: account ? "Edit Scorekeeper" : "Create Scorekeeper",
        description: account
          ? "Update account details or replace the password."
          : "Create a new scorekeeper account.",
        body: (
          <FormLayout
            id={form.id}
            noValidate
            onSubmit={form.submit}
            aria-busy={form.saving}
          >
            {profileFields.map(({ name, ...field }) => (
              <FormField
                {...field}
                key={name}
                id={`${form.id}-${name}`}
                name={name}
                required={name === "lastName" ? !account : field.required}
                value={form.values[name]}
                error={form.errors[name]}
                disabled={form.saving}
                onChange={(event) => form.change(name, event.target.value)}
              />
            ))}
            {!account && (
              <FormField
                id={`${form.id}-initialPassword`}
                name="initialPassword"
                label="Initial Password"
                type="password"
                autoComplete="new-password"
                required
                value={form.values.initialPassword}
                error={form.errors.initialPassword}
                disabled={form.saving}
                onChange={(event) =>
                  form.change("initialPassword", event.target.value)
                }
              />
            )}
            <Alert tone="success" message={notice} autoDismiss={false} />
          </FormLayout>
        ),
        feedback: form.error && (
          <Alert title="Could not save scorekeeper." message={form.error} />
        ),
        actions: [
          ...(account
            ? ([
                {
                  id: "reset",
                  kind: "button",
                  label: "Reset Password",
                  variant: "outline",
                  onClick: () => setMode("password"),
                },
                {
                  id: "delete",
                  kind: "button",
                  label: "Delete Account",
                  variant: "destructive",
                  onClick: () => setMode("delete"),
                },
              ] satisfies DialogAction[])
            : []),
          {
            ...submitAction(
              account ? "Save Changes" : "Create Scorekeeper",
              form,
            ),
            disabled:
              Boolean(account) &&
              Object.keys(changedProfile(initialProfile, form.values))
                .length === 0,
          },
          cancel(onClose),
        ],
        busy: form.saving,
        onClose,
        finalFocus,
      }}
    />
  );
}

function PasswordDialog({
  api,
  account,
  onClose,
  onReplaced,
}: DialogControls & {
  api: DialogProps["api"];
  account: Scorekeeper;
  onReplaced: () => void;
}) {
  const form = useForm({
    initialValues: { password: "" },
    clearErrorOnChange: true,
    validate: ({ password }) => ({ password: passwordError(password) }),
    async onSave({ password }) {
      await api.replacePassword(account.id, password);
      onReplaced();
    },
    onSaveError: (error) => saveError(error, ["password"]),
  });

  return (
    <ConfiguredDialog
      config={{
        title: "Reset Password",
        description:
          "Set a new password. The scorekeeper will need to sign in again on every device.",
        body: (
          <FormLayout
            id={form.id}
            noValidate
            onSubmit={form.submit}
            aria-busy={form.saving}
          >
            <FormField
              id={`${form.id}-password`}
              name="password"
              label="New Password"
              type="password"
              autoComplete="new-password"
              required
              value={form.values.password}
              error={form.errors.password}
              disabled={form.saving}
              onChange={(event) => form.change("password", event.target.value)}
            />
          </FormLayout>
        ),
        feedback: form.error && (
          <Alert title="Could not replace password." message={form.error} />
        ),
        actions: [submitAction("Replace Password", form), cancel(onClose)],
        busy: form.saving,
        onClose,
      }}
    />
  );
}

function DeleteDialog({
  api,
  account,
  onClose,
  onDeleted,
  finalFocus,
}: DialogControls & {
  api: DialogProps["api"];
  account: Scorekeeper;
  onDeleted: DialogProps["onDeleted"];
}) {
  const form = useForm({
    initialValues: {},
    validate: () => ({}),
    async onSave() {
      await api.remove(account.id);
      await onDeleted(account.id);
    },
    onSaveError: (error) => saveError(error, []),
  });

  return (
    <ConfiguredDialog
      config={{
        title: "Delete Scorekeeper?",
        description:
          "This permanently removes application access across all tournaments and clears the account’s event assignments. Tournament and scoring records are preserved.",
        summary: (
          <>
            <strong>{scorekeeperName(account)}</strong>
            <span>{account.email}</span>
          </>
        ),
        body: <FormLayout id={form.id} onSubmit={form.submit} />,
        feedback: form.error && (
          <Alert title="Could not delete scorekeeper." message={form.error} />
        ),
        actions: [
          submitAction("Delete Account", form, "destructive"),
          cancel(onClose),
        ],
        busy: form.saving,
        onClose,
        finalFocus,
      }}
    />
  );
}
