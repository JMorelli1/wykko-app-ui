"use client";

import { Logo } from "@/components/Logo";
import { useSession } from "@/components/Session";
import { Badge } from "@/components/ui/badge";
import type { AccountRole } from "@/lib/auth/types";
import { assignedTournamentsOptions } from "@/lib/tournaments/assigned";
import { formatStart } from "@/lib/tournaments/datetime";
import { tournamentOptions } from "@/lib/tournaments/queries";
import { parseTournamentId, tournamentHref } from "@/lib/tournaments/url";
import { useBrowserTimeZone } from "@/lib/tournaments/use-browser-time-zone";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { AccountMenu } from "./AccountMenu";

import styles from "./Menu.module.css";

const tabs = {
  admin: [
    { label: "Overview", href: "/overview" },
    { label: "Scorekeepers", href: "/scorekeepers" },
    { label: "Competitors", href: "/competitors" },
    { label: "Events", href: "/events" },
    { label: "Rings", href: "/rings" },
  ],
  scorekeeper: [{ label: "My Events", href: "/myevents" }],
};

function centerActiveTab(nav: HTMLElement | null) {
  if (
    !nav ||
    nav.scrollWidth <= nav.clientWidth ||
    !window.matchMedia("(max-width: 768px)").matches
  ) {
    return;
  }

  const activeTab = nav.querySelector('a[aria-current="page"]');
  if (!activeTab) return;

  const tabBounds = activeTab.getBoundingClientRect();
  const tabCenter = tabBounds.left + tabBounds.width / 2;
  const navCenter =
    nav.getBoundingClientRect().left + nav.clientLeft + nav.clientWidth / 2;

  nav.scrollBy({
    left: tabCenter - navCenter,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

function TournamentNavigation({ role }: { role: AccountRole }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const identity = parseTournamentId(params);
  const navigation = useRef<HTMLElement>(null);

  useEffect(() => {
    centerActiveTab(navigation.current);
  }, [pathname]);

  return (
    <nav
      ref={navigation}
      className={styles.tabs}
      aria-label={
        role === "admin" ? "Tournament navigation" : "Scorekeeper navigation"
      }
    >
      {tabs[role].map(({ label, href }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={
              identity.status === "valid"
                ? tournamentHref(href, params, identity.id)
                : href
            }
            aria-current={active ? "page" : undefined}
            onNavigate={
              active ? () => centerActiveTab(navigation.current) : undefined
            }
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function TournamentLabel({
  tournament,
}: {
  tournament?: { name: string; startTimestamp: string; status?: string };
}) {
  const zone = useBrowserTimeZone();
  return tournament ? (
    <div className={styles.tournament}>
      <span className={styles.tournamentEyebrow}>Tournament</span>
      <div className={styles.tournamentLine}>
        <strong>{tournament.name}</strong>
        <time dateTime={tournament.startTimestamp}>
          {formatStart(tournament.startTimestamp, zone)}
        </time>
        {tournament.status === "CLOSED" && (
          <Badge variant="inactive">Closed</Badge>
        )}
      </div>
    </div>
  ) : null;
}

function AdminTournament({ id }: { id: number }) {
  const { data } = useQuery(tournamentOptions(id));
  return <TournamentLabel tournament={data} />;
}
function AssignedTournament({ id }: { id: number }) {
  const { account } = useSession();
  const { data } = useQuery(assignedTournamentsOptions(account.id));
  return (
    <TournamentLabel tournament={data?.find((t) => t.tournamentId === id)} />
  );
}
function HeaderTournament({ role }: { role: AccountRole }) {
  const identity = parseTournamentId(useSearchParams());
  if (identity.status !== "valid") return null;
  return role === "admin" ? (
    <AdminTournament id={identity.id} />
  ) : (
    <AssignedTournament id={identity.id} />
  );
}
export function Menu() {
  const { account, status } = useSession();
  return (
    <div className={styles.menu}>
      <div className={styles.topRow}>
        <Logo eager className={styles.brand} />
        {status === "ready" && (
          <Suspense fallback={null}>
            <HeaderTournament role={account.accountRole} />
          </Suspense>
        )}
        <AccountMenu />
      </div>
      {status === "ready" && (
        <Suspense fallback={null}>
          <TournamentNavigation role={account.accountRole} />
        </Suspense>
      )}
    </div>
  );
}
