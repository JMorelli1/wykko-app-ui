"use client";

import {
  ConfiguredDialog,
  type DialogControls,
} from "@/components/ConfiguredDialog";
import { TournamentCreationDialog } from "@/components/TournamentCreationDialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatStart } from "@/lib/tournaments/datetime";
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
import type { Tournament, TournamentStatus } from "@/lib/tournaments/types";
import { parseTournamentId, tournamentHref } from "@/lib/tournaments/url";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import styles from "./ManageTournamentsDialog.module.css";

const statusBadges = {
  ACTIVE: { label: "Active", variant: "success" },
  SETUP: { label: "Setup", variant: "info" },
  CLOSED: { label: "Closed", variant: "inactive" },
} as const satisfies Record<
  TournamentStatus,
  { label: string; variant: "success" | "info" | "inactive" }
>;

const statusOrder: Record<TournamentStatus, number> = {
  ACTIVE: 0,
  SETUP: 1,
  CLOSED: 2,
};

/** Active first, then setup, then closed; newest start first within each group. */
function sortTournaments(tournaments: Tournament[]) {
  return [...tournaments].sort(
    (a, b) =>
      statusOrder[a.status ?? "SETUP"] - statusOrder[b.status ?? "SETUP"] ||
      Date.parse(b.startTimestamp) - Date.parse(a.startTimestamp),
  );
}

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
  const timeZone = useBrowserTimeZone();
  const nameId = useId();
  const pathname = usePathname();
  const identity = parseTournamentId(useSearchParams());
  const currentId = identity.status === "valid" ? identity.id : undefined;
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

  const list = tournaments.data ? sortTournaments(tournaments.data) : [];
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
        <ul className={styles.list} aria-label="Tournaments">
          {list.map((tournament) => {
            const status = tournament.status ?? "SETUP";
            const badge = statusBadges[status];
            const pending = pendingId === tournament.tournamentId;
            const name = `${nameId}-${tournament.tournamentId}`;
            return (
              <li key={tournament.tournamentId} className={styles.row}>
                <div className={styles.details}>
                  <div className={styles.heading}>
                    <Link
                      id={name}
                      className={styles.name}
                      href={tournamentHref(
                        sectionPath(pathname),
                        new URLSearchParams(),
                        tournament.tournamentId,
                      )}
                      aria-current={
                        tournament.tournamentId === currentId
                          ? "true"
                          : undefined
                      }
                      onNavigate={(event) => {
                        if (busy) event.preventDefault();
                        else onClose();
                      }}
                    >
                      {tournament.name}
                    </Link>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                    {tournament.tournamentId === currentId && (
                      <span className={styles.current}>Viewing</span>
                    )}
                  </div>
                  <small className={styles.meta}>
                    {tournament.venue} ·{" "}
                    {formatStart(tournament.startTimestamp, timeZone)}
                  </small>
                </div>
                {status === "SETUP" && (
                  <Button
                    size="sm"
                    className={styles.action}
                    disabled={busy || Boolean(active)}
                    aria-describedby={name}
                    onClick={() =>
                      void run("activate", tournament.tournamentId)
                    }
                  >
                    {pending ? "Activating…" : "Make active"}
                  </Button>
                )}
                {status === "CLOSED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className={styles.action}
                    disabled={busy}
                    aria-describedby={name}
                    onClick={() => void run("export", tournament.tournamentId)}
                  >
                    <Download size={16} aria-hidden="true" />
                    {pending ? "Exporting…" : "Export results"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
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
