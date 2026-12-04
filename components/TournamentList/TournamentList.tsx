"use client";

import { Badge } from "@/components/ui/badge";
import { formatStart } from "@/lib/tournaments/datetime";
import type { TournamentStatus } from "@/lib/tournaments/types";
import { parseTournamentId } from "@/lib/tournaments/url";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useId, type ReactNode } from "react";
import styles from "./TournamentList.module.css";

/** The fields a row needs; assigned-tournament summaries have no venue. */
export type TournamentListItem = {
  tournamentId: number;
  name: string;
  startTimestamp: string;
  venue?: string;
  status?: string;
};

/** Class for a row's action control, so it keeps its size beside the details. */
export const tournamentActionClass = styles.action;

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

/** Unknown or missing statuses read as setup. */
export function tournamentStatus(status?: string): TournamentStatus {
  return status && status in statusOrder
    ? (status as TournamentStatus)
    : "SETUP";
}

/** Active first, then setup, then closed; newest start first within each group. */
export function sortTournaments<T extends TournamentListItem>(
  tournaments: T[],
) {
  return [...tournaments].sort(
    (a, b) =>
      statusOrder[tournamentStatus(a.status)] -
        statusOrder[tournamentStatus(b.status)] ||
      Date.parse(b.startTimestamp) - Date.parse(a.startTimestamp),
  );
}

/**
 * Tournaments as rows: the name opens the tournament, with its status, start
 * and venue. The tournament in the URL is marked as the one being viewed.
 * `action` adds a control to each row, labelled by the row's name.
 */
export function TournamentList<T extends TournamentListItem>({
  tournaments,
  href,
  onNavigate,
  action,
}: {
  tournaments: T[];
  href: (tournament: T) => string;
  onNavigate: (event: { preventDefault: () => void }) => void;
  action?: (tournament: T, nameId: string) => ReactNode;
}) {
  const timeZone = useBrowserTimeZone();
  const nameId = useId();
  const identity = parseTournamentId(useSearchParams());
  const currentId = identity.status === "valid" ? identity.id : undefined;

  return (
    <ul className={styles.list} aria-label="Tournaments">
      {sortTournaments(tournaments).map((tournament) => {
        const badge = statusBadges[tournamentStatus(tournament.status)];
        const name = `${nameId}-${tournament.tournamentId}`;
        const current = tournament.tournamentId === currentId;
        const start = formatStart(tournament.startTimestamp, timeZone);
        return (
          <li key={tournament.tournamentId} className={styles.row}>
            <div className={styles.details}>
              <div className={styles.heading}>
                <Link
                  id={name}
                  className={styles.name}
                  href={href(tournament)}
                  aria-current={current ? "true" : undefined}
                  onNavigate={onNavigate}
                >
                  {tournament.name}
                </Link>
                <Badge variant={badge.variant}>{badge.label}</Badge>
                {current && <span className={styles.current}>Viewing</span>}
              </div>
              <small className={styles.meta}>
                {tournament.venue ? `${tournament.venue} · ${start}` : start}
              </small>
            </div>
            {action?.(tournament, name)}
          </li>
        );
      })}
    </ul>
  );
}
