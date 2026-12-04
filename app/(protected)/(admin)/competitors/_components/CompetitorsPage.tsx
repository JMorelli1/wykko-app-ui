import { CommonList, CommonListItem } from "@/components/CommonList";
import { requestMessage } from "@/components/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  useCompetitorMutations,
  useCompetitors,
} from "@/lib/competitors/queries";
import type { CompetitorInput } from "@/lib/competitors/types";
import { useTournament } from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { CompetitorDialog } from "./CompetitorDialog";
import type { DialogState } from "./CompetitorDialog.types";
import { CompetitorsHeader } from "./CompetitorsHeader";
import styles from "./CompetitorsPage.module.css";

export function CompetitorsPage({ tournamentId }: { tournamentId: number }) {
  const tournament = useTournament(tournamentId);
  const closed = isTournamentClosed(tournament.data);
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
    else {
      const saved = await mutations.create.mutateAsync(input);
      if (alive.current)
        setDialog({
          kind: "events",
          tournamentId,
          registrationId: saved.registrationId,
          competitorName: `${saved.firstName} ${saved.lastName}`,
        });
      return;
    }
    if (alive.current) {
      close();
      setNotice("Competitor updated successfully.");
    }
  }
  function finishEvents(count: number) {
    close();
    setNotice(
      count > 0
        ? `Competitor registered and entered in ${count} ${count === 1 ? "event" : "events"}.`
        : "Competitor registered successfully.",
    );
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

  const handleOnClick = ({
    dialogContext,
    button,
  }: {
    dialogContext: DialogState;
    button: HTMLButtonElement;
  }) => {
    if (button) dialogTrigger.current = button;
    restoringFocus.current = false;
    mutations.remove.reset();
    setNotice("");
    setDialog(dialogContext);
  };

  return (
    <section>
      <CompetitorsHeader
        extraActions={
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
        actionBar={
          <>
            {!closed && (
              <Button
                type="button"
                ref={registerButton}
                onClick={(event) =>
                  show({ kind: "register" }, event.currentTarget)
                }
              >
                Register Competitor
              </Button>
            )}
            <Input
              className={styles.searchBar}
              aria-label="Search competitors"
              placeholder="Search competitors"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </>
        }
      />
      {roster.error && (
        <Alert
          title="Could not refresh roster."
          message={requestMessage(roster.error)}
        />
      )}
      {tournament.error && (
        <Alert
          title="Could not refresh tournament."
          message={requestMessage(tournament.error)}
          action={
            <Button
              type="button"
              variant="link"
              onClick={() => void tournament.refetch()}
            >
              Try again
            </Button>
          }
        />
      )}
      <Alert tone="success" message={notice} />
      {roster.isSuccess && roster.data.length === 0 && (
        <Alert
          tone="empty"
          message={
            closed
              ? "No competitors were registered for this tournament."
              : "No competitors registered yet. Add the first competitor above."
          }
        />
      )}
      {roster.data.length > 0 && filtered.length === 0 && (
        <Alert tone="empty" message="No competitors match your search." />
      )}
      <CommonList totalTitle="Total competitors">
        {filtered.map((entry) => (
          <CommonListItem
            key={entry.registrationId}
            avatar={
              <span className={styles.avatar} aria-hidden="true">
                {(entry.firstName[0] ?? "") + (entry.lastName[0] ?? "")}
              </span>
            }
            title={`${entry.firstName} ${entry.lastName}`}
            onEdit={
              closed
                ? undefined
                : (event) =>
                    handleOnClick({
                      dialogContext: {
                        kind: "edit",
                        registrationId: entry.registrationId,
                        tournamentId,
                      },
                      button: event.currentTarget,
                    })
            }
            onRemove={
              closed
                ? undefined
                : (event) =>
                    handleOnClick({
                      dialogContext: {
                        kind: "delete",
                        registrationId: entry.registrationId,
                        tournamentId,
                      },
                      button: event.currentTarget,
                    })
            }
          />
        ))}
      </CommonList>
      {!closed && (
        <CompetitorDialog
          dialog={dialog}
          tournamentName={tournament.data.name}
          onSave={save}
          onClose={close}
          onEdit={(current) => show({ ...current, kind: "edit" })}
          onDelete={() => void remove()}
          onEventsDone={finishEvents}
          finalFocus={finalFocus}
          deleting={mutations.remove.isPending}
          deleteError={mutations.remove.error}
        />
      )}
    </section>
  );
}
