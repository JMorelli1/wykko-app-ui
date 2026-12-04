"use client";

import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { TournamentCreationDialog } from "@/components/TournamentCreationDialog";
import {
  TournamentList,
  tournamentActionClass,
} from "@/components/TournamentList";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  redirectIfSignedOut,
  tournamentNotice,
  type TournamentAction,
} from "@/lib/tournaments/errors";
import {
  tournamentListOptions,
  useActivateTournament,
  useExportTournamentResults,
} from "@/lib/tournaments/queries";
import { tournamentHref } from "@/lib/tournaments/url";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import styles from "./ManageTournamentsDialog.module.css";

const sections = ["overview", "competitors", "events", "rings", "scorekeepers"];

/** Stay in the current admin section when switching tournaments; detail pages go back to their section's list. */
function sectionPath(pathname: string) {
  const section = pathname.split("/")[1];
  return sections.includes(section) ? `/${section}` : "/overview";
}

type Notice =
  | { kind: "failure"; action: TournamentAction; error: unknown }
  | { kind: "created"; name: string };

export function ManageTournamentsDialog({
  onClose,
  finalFocus,
}: DialogControls) {
  const tournaments = useQuery(tournamentListOptions());
  const activate = useActivateTournament();
  const exportResults = useExportTournamentResults();
  const pathname = usePathname();
  const [pendingId, setPendingId] = useState<number>();
  const [notice, setNotice] = useState<Notice>();
  const [creating, setCreating] = useState(false);
  const busy = activate.isPending || exportResults.isPending;

  async function run(
    action: "activate" | "export",
    tournamentId: number,
  ): Promise<void> {
    if (busy) return;
    setNotice(undefined);
    setPendingId(tournamentId);
    try {
      if (action === "activate") await activate.mutateAsync(tournamentId);
      else await exportResults.mutateAsync(tournamentId);
    } catch (error) {
      if (!redirectIfSignedOut(error))
        setNotice({ kind: "failure", action, error });
      // A conflict means the list is out of date; show who is active now.
      if (action === "activate") void tournaments.refetch();
    } finally {
      setPendingId(undefined);
    }
  }

  const list = tournaments.data ?? [];
  const active = list.find((tournament) => tournament.status === "ACTIVE");

  let body;
  if (tournaments.isPending) {
    body = <Alert tone="loading" message="Loading tournaments…" />;
  } else if (tournaments.isError) {
    body = (
      <Alert
        {...tournamentNotice(tournaments.error, "list")}
        action={
          <Button
            variant="outline"
            size="sm"
            disabled={tournaments.isFetching}
            onClick={() => void tournaments.refetch()}
          >
            {tournaments.isFetching ? "Retrying…" : "Retry"}
          </Button>
        }
      />
    );
  } else if (list.length === 0) {
    body = (
      <Alert tone="empty" message="No tournaments have been created yet." />
    );
  } else {
    body = (
      <>
        <TournamentList
          tournaments={list}
          href={(tournament) =>
            tournamentHref(
              sectionPath(pathname),
              new URLSearchParams(),
              tournament.tournamentId,
            )
          }
          onNavigate={(event) => {
            if (busy) event.preventDefault();
            else onClose();
          }}
          action={(tournament, name) => {
            const pending = pendingId === tournament.tournamentId;
            if (tournament.status === "SETUP" || !tournament.status)
              return (
                <Button
                  size="sm"
                  className={tournamentActionClass}
                  disabled={busy || Boolean(active)}
                  aria-describedby={name}
                  onClick={() => void run("activate", tournament.tournamentId)}
                >
                  {pending ? "Activating…" : "Make active"}
                </Button>
              );
            if (tournament.status === "CLOSED")
              return (
                <Button
                  size="sm"
                  variant="outline"
                  className={tournamentActionClass}
                  disabled={busy}
                  aria-describedby={name}
                  onClick={() => void run("export", tournament.tournamentId)}
                >
                  <Download size={16} aria-hidden="true" />
                  {pending ? "Exporting…" : "Export results"}
                </Button>
              );
            return null;
          }}
        />
        {active && list.some((tournament) => tournament.status === "SETUP") && (
          <p className={styles.hint}>
            Close {active.name} before activating another tournament. Only one
            tournament can be active at a time.
          </p>
        )}
      </>
    );
  }

  if (creating) {
    return (
      <TournamentCreationDialog
        onClose={() => setCreating(false)}
        finalFocus={finalFocus}
        onCreated={(created) => {
          setCreating(false);
          setNotice({ kind: "created", name: created.name });
          // Creating marks the list stale without refetching; show the new tournament now.
          void tournaments.refetch();
        }}
      />
    );
  }

  return (
    <ConfiguredDialog
      config={{
        title: "Manage tournaments",
        description:
          "Create a tournament, activate one that is in setup, or export the results of a closed tournament.",
        body,
        feedback:
          notice?.kind === "failure" ? (
            <Alert {...tournamentNotice(notice.error, notice.action)} />
          ) : notice?.kind === "created" ? (
            <Alert
              tone="success"
              title={`${notice.name} created.`}
              message="It stays in setup until you make it active."
            />
          ) : undefined,
        actions: [
          {
            id: "close",
            kind: "button",
            label: "Close",
            variant: "outline",
            onClick: onClose,
          },
          {
            id: "create",
            kind: "button",
            label: "Create tournament",
            variant: "default",
            onClick: () => {
              setNotice(undefined);
              setCreating(true);
            },
          },
        ],
        busy,
        onClose,
        finalFocus,
      }}
    />
  );
}
