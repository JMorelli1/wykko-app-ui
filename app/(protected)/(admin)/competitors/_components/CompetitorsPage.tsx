import { requestMessage } from "@/components/Query/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useCompetitorMutations,
  useCompetitors,
} from "@/lib/competitors/queries";
import type { CompetitorInput } from "@/lib/competitors/types";
import { useTournament } from "@/lib/tournaments/queries";
import { useCallback, useEffect, useRef, useState } from "react";
import { CompetitorDialog } from "./CompetitorDialog";
import type { DialogState } from "./CompetitorDialog.types";
import { CompetitorsHeader } from "./CompetitorsHeader";
import styles from "../page.module.css";

const actionLabels = {
  details: "View",
  edit: "Edit",
  delete: "Delete",
} as const;

export function CompetitorsPage({ tournamentId }: { tournamentId: number }) {
  const tournament = useTournament(tournamentId);
  const roster = useCompetitors(tournamentId);
  const mutations = useCompetitorMutations(tournamentId);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<DialogState>({ kind: "closed" });
  const alive = useRef(true);
  const deleteBusy = useRef(false);
  const registerButton = useRef<HTMLButtonElement>(null);
  const dialogTrigger = useRef<HTMLButtonElement>(null);
  const restoringFocus = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const close = useCallback(() => {
    restoringFocus.current = true;
    setDialog({ kind: "closed" });
  }, []);
  const finalFocus = useCallback(() => {
    if (!restoringFocus.current) return false;
    const trigger = dialogTrigger.current;
    return (trigger?.isConnected ? trigger : registerButton.current) ?? false;
  }, []);
  function show(next: DialogState, trigger?: HTMLButtonElement) {
    if (trigger) dialogTrigger.current = trigger;
    restoringFocus.current = false;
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
        dialogTrigger.current = registerButton.current;
        close();
        setNotice("Competitor registration deleted.");
      }
    } catch {
      /* Mutation error remains in the confirmation dialog. */
    } finally {
      deleteBusy.current = false;
    }
  }
  const filtered = roster.data.filter((entry) =>
    `${entry.firstName} ${entry.lastName}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <CompetitorsHeader
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={roster.isFetching}
            onClick={() => void roster.refetch()}
          >
            {roster.isFetching ? "Refreshing roster…" : "Refresh roster"}
          </Button>
        }
      />
      {roster.error && (
        <p role="alert">
          Could not refresh roster. {requestMessage(roster.error)}
        </p>
      )}
      {tournament.error && (
        <p role="alert">
          Could not refresh tournament. {requestMessage(tournament.error)}{" "}
          <Button
            type="button"
            variant="link"
            onClick={() => void tournament.refetch()}
          >
            Try again
          </Button>
        </p>
      )}
      <Button
        type="button"
        className={styles.registerButton}
        ref={registerButton}
        onClick={(event) => show({ kind: "register" }, event.currentTarget)}
      >
        Register competitor / walk-in
      </Button>
      <label className={styles.search}>
        <span className="sr-only">Search competitors</span>
        <Input
          placeholder="Search competitors"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <p className={styles.count}>
        Total competitors: <b>{roster.data.length}</b>
      </p>
      {notice && (
        <div className={styles.notice}>
          <Alert tone="success" message={notice} />
        </div>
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
              {(["edit", "delete"] as const).map((kind) => (
                <Button
                  key={kind}
                  style={{minWidth: '50px'}}
                  type="button"
                  variant={kind === "delete" ? "destructive" : "outline"}
                  size="sm"
                  aria-label={`${actionLabels[kind]} ${entry.firstName} ${entry.lastName}`}
                  onClick={(event) =>
                    show(
                      {
                        kind,
                        tournamentId,
                        registrationId: entry.registrationId,
                      },
                      event.currentTarget,
                    )
                  }
                >
                  {actionLabels[kind]}
                </Button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <CompetitorDialog
        dialog={dialog}
        tournamentName={tournament.data.name}
        onSave={save}
        onClose={close}
        onEdit={(current) => show({ ...current, kind: "edit" })}
        onDelete={() => void remove()}
        finalFocus={finalFocus}
        deleting={mutations.remove.isPending}
        deleteError={mutations.remove.error}
      />
    </>
  );
}
