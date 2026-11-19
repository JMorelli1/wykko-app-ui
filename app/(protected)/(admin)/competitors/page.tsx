"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { RegistrationForm } from "@/components/Competitors/RegistrationForm";
import { useSession } from "@/components/Session";
import { PageContentHeader } from "@/components/PageContentHeader";
import {
  QueryBoundary,
  requestMessage,
} from "@/components/Query/QueryBoundary";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { useTournament } from "@/lib/tournaments/queries";
import {
  useCompetitor,
  useCompetitors,
  useCompetitorMutations,
} from "@/lib/competitors/queries";
import type { CompetitorInput } from "@/lib/competitors/types";
import styles from "./page.module.css";

type DialogState =
  | { kind: "closed" }
  | { kind: "register"; tournamentId: number }
  | {
      kind: "edit" | "details" | "delete";
      tournamentId: number;
      registrationId: number;
    };

export default function CompetitorsPage() {
  const { account, status } = useSession();
  return (
    <section className={styles.page}>
      <PageContentHeader
        eyebrow="TOURNAMENT SETUP"
        title="Competitors"
        description="Manage registrations for the current tournament."
      />
      {status === "ready" && account.accountRole === "admin" ? (
        <TournamentScope>
          {(id) => (
            <QueryBoundary key={id} loading="Loading registered competitors…">
              <CompetitorRoster key={id} tournamentId={id} />
            </QueryBoundary>
          )}
        </TournamentScope>
      ) : (
        <p role="alert">
          Only signed-in administrators can manage competitor registrations.
        </p>
      )}
    </section>
  );
}

function CompetitorRoster({ tournamentId }: { tournamentId: number }) {
  const tournament = useTournament(tournamentId);
  const roster = useCompetitors(tournamentId);
  const mutations = useCompetitorMutations(tournamentId);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<DialogState>({ kind: "closed" });
  const alive = useRef(true);
  const deleteBusy = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const close = useCallback(() => setDialog({ kind: "closed" }), []);
  const filtered = roster.data.filter((entry) =>
    `${entry.firstName} ${entry.lastName}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const busy =
    mutations.create.isPending ||
    mutations.update.isPending ||
    mutations.remove.isPending;
  function show(next: DialogState) {
    mutations.remove.reset();
    setNotice("");
    setDialog(next);
  }
  async function save(input: CompetitorInput) {
    const editing = dialog.kind === "edit";
    if (editing)
      await mutations.update.mutateAsync({
        registrationId: dialog.registrationId,
        input,
      });
    else await mutations.create.mutateAsync(input);
    if (alive.current) {
      close();
      setNotice(
        editing
          ? "Competitor updated successfully."
          : "Competitor registered successfully.",
      );
    }
  }
  async function remove() {
    if (deleteBusy.current || dialog.kind !== "delete") return;
    deleteBusy.current = true;
    try {
      await mutations.remove.mutateAsync(dialog.registrationId);
      if (alive.current) {
        close();
        setNotice("Competitor registration deleted.");
      }
    } catch {
      /* Mutation error remains in the confirmation dialog. */
    } finally {
      deleteBusy.current = false;
    }
  }
  return (
    <>
      <button
        type="button"
        className={styles.smallButton}
        disabled={roster.isFetching}
        onClick={() => void roster.refetch()}
      >
        {roster.isFetching ? "Refreshing roster…" : "Refresh roster"}
      </button>
      {roster.error && (
        <p role="alert">
          Could not refresh roster. {requestMessage(roster.error)}
        </p>
      )}
      {tournament.error && (
        <p role="alert">
          Could not refresh tournament. {requestMessage(tournament.error)}{" "}
          <button onClick={() => void tournament.refetch()}>Try again</button>
        </p>
      )}
      <button
        className={styles.primary}
        onClick={() => show({ kind: "register", tournamentId })}
      >
        Register competitor / walk-in
      </button>
      <label className={styles.search}>
        <span className={styles.srOnly}>Search competitors</span>
        <input
          placeholder="Search competitors"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p className={styles.count}>
        Total competitors: <b>{roster.data.length}</b>
      </p>
      {notice && (
        <p role="status" className={styles.success}>
          {notice}
        </p>
      )}
      {roster.data.length === 0 && (
        <p className={styles.empty}>
          No competitors registered yet. Add the first competitor above.
        </p>
      )}
      {roster.data.length > 0 && filtered.length === 0 && (
        <p className={styles.empty}>No competitors match your search.</p>
      )}
      <ul className={styles.roster} aria-label="Tournament roster">
        {filtered.map((entry) => (
          <li className={styles.entry} key={entry.registrationId}>
            <span className={styles.avatar} aria-hidden="true">
              {(entry.firstName[0] ?? "") + (entry.lastName[0] ?? "")}
            </span>
            <div className={styles.person}>
              <strong>
                {entry.firstName} {entry.lastName}
              </strong>
            </div>
            <div className={styles.entryButtons}>
              <span className={styles.registered}>Registered</span>
              {(["details", "edit", "delete"] as const).map((kind) => (
                <button
                  key={kind}
                  className={kind === "delete" ? styles.redOutline : undefined}
                  aria-label={`${kind === "details" ? "View" : kind === "edit" ? "Edit" : "Delete"} ${entry.firstName} ${entry.lastName}`}
                  onClick={() =>
                    show({
                      kind,
                      tournamentId,
                      registrationId: entry.registrationId,
                    })
                  }
                >
                  {kind === "details"
                    ? "View"
                    : kind === "edit"
                      ? "Edit"
                      : "Delete"}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {dialog.kind !== "closed" && (
        <Dialog
          title={
            dialog.kind === "register"
              ? "Register competitor"
              : dialog.kind === "edit"
                ? "Edit competitor"
                : dialog.kind === "details"
                  ? "Competitor details"
                  : "Delete competitor registration?"
          }
          onClose={close}
          disabled={busy}
        >
          {dialog.kind === "register" ? (
            <RegistrationForm onSave={save} onCancel={close} />
          ) : (
            <QueryBoundary
              key={`${dialog.kind}-${dialog.registrationId}`}
              loading="Loading competitor details…"
            >
              <CompetitorDialogContent
                dialog={dialog}
                tournamentName={tournament.data.name}
                onSave={save}
                onClose={close}
                onEdit={() => show({ ...dialog, kind: "edit" })}
                onDelete={() => void remove()}
                deleting={mutations.remove.isPending}
                deleteError={mutations.remove.error}
              />
            </QueryBoundary>
          )}
        </Dialog>
      )}
    </>
  );
}

function CompetitorDialogContent({
  dialog,
  tournamentName,
  onSave,
  onClose,
  onEdit,
  onDelete,
  deleting,
  deleteError,
}: {
  dialog: Extract<DialogState, { registrationId: number }>;
  tournamentName: string;
  onSave: (input: CompetitorInput) => Promise<void>;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  deleting: boolean;
  deleteError: Error | null;
}) {
  const { data, error, refetch } = useCompetitor(
    dialog.tournamentId,
    dialog.registrationId,
  );
  if (dialog.kind === "edit")
    return (
      <RegistrationForm initial={data} onSave={onSave} onCancel={onClose} />
    );
  return (
    <>
      {error && (
        <p role="alert">
          Could not refresh competitor details. {requestMessage(error)}{" "}
          <button onClick={() => void refetch()}>Try again</button>
        </p>
      )}
      <p className={styles.muted}>Tournament registration</p>
      <div className={styles.highlight}>
        <strong>
          {data.firstName} {data.lastName}
        </strong>
        <small>Registered · {tournamentName}</small>
      </div>
      {dialog.kind === "delete" ? (
        <>
          <p className={styles.warning}>
            Deletion removes associated event entries and match participation.
            It must be blocked if any associated event has scores or posted
            results.
          </p>
          {deleteError && (
            <p role="alert" className={styles.error}>
              {requestMessage(deleteError)}
            </p>
          )}
          <div className={styles.actions}>
            <button
              className={styles.danger}
              disabled={deleting}
              onClick={onDelete}
            >
              {deleting ? "Deleting…" : "Confirm deletion"}
            </button>
            <button
              className={styles.secondary}
              disabled={deleting}
              onClick={onClose}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.muted}>
            Registration is saved under this tournament. No email address is
            required.
          </p>
          <p className={styles.muted}>
            Event assignment and ring placement are handled separately.
          </p>
          <div className={styles.actions}>
            <button className={styles.primary} onClick={onEdit}>
              Edit registration
            </button>
            <button className={styles.secondary} onClick={onClose}>
              Close
            </button>
          </div>
        </>
      )}
    </>
  );
}
