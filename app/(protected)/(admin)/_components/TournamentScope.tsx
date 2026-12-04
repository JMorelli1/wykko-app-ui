"use client";
import { QueryBoundary } from "@/components/QueryBoundary";
import { useSession } from "@/components/Session";
import { Alert } from "@/components/ui/alert";
import { defaultTournament } from "@/lib/tournaments/default";
import { useTournament, useTournaments } from "@/lib/tournaments/queries";
import { isTournamentClosed } from "@/lib/tournaments/types";
import { tournamentHref } from "@/lib/tournaments/url";
import { useTournamentId } from "@/lib/tournaments/useTournamentId";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

/** Render children for the resolved tournament; the render prop receives its id and closed state. */
export type ScopeChildren =
  ReactNode | ((id: number, scope: { closed: boolean }) => ReactNode);

const subscribe = () => () => {};
const browser = () => true;
const server = () => false;

function ResolveTournament({
  empty,
  fallbackHeader,
}: {
  empty?: ReactNode;
  fallbackHeader?: ReactNode;
}) {
  const { data } = useTournaments();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const id = defaultTournament(data)?.tournamentId;
  useEffect(() => {
    if (id)
      router.replace(tournamentHref(pathname, params, id), { scroll: false });
  }, [id, params, pathname, router]);
  return (
    <>
      {fallbackHeader}
      {id ? (
        <Alert tone="loading" message="Opening current tournament…" />
      ) : (
        (empty ?? (
          <Alert
            tone="empty"
            message="No tournaments yet."
            action={
              <>
                <Link href="/overview">Create a tournament</Link> before
                registering competitors.
              </>
            }
          />
        ))
      )}
    </>
  );
}

export function TournamentScope({
  children,
  empty,
  fallbackHeader,
}: {
  children: ScopeChildren;
  empty?: ReactNode;
  fallbackHeader?: ReactNode;
}) {
  const { status } = useSession();
  const hydrated = useSyncExternalStore(subscribe, browser, server);
  if (!hydrated || status !== "ready")
    return (
      <>
        {fallbackHeader}
        <Alert tone="loading" message="Loading tournament workspace…" />
      </>
    );
  return (
    <QueryBoundary
      loading="Loading tournament workspace…"
      fallbackHeader={fallbackHeader}
    >
      <TournamentRoute empty={empty} fallbackHeader={fallbackHeader}>
        {children}
      </TournamentRoute>
    </QueryBoundary>
  );
}

function TournamentRoute({
  children,
  empty,
  fallbackHeader,
}: {
  children: ScopeChildren;
  empty?: ReactNode;
  fallbackHeader?: ReactNode;
}) {
  const identity = useTournamentId();
  if (identity.status === "invalid")
    return (
      <>
        {fallbackHeader}
        <Alert
          title="Invalid tournament link."
          action={<Link href="/overview">Return to overview</Link>}
        />
      </>
    );
  if (identity.status === "missing")
    return (
      <QueryBoundary
        loading="Loading tournaments…"
        fallbackHeader={fallbackHeader}
      >
        <ResolveTournament empty={empty} fallbackHeader={fallbackHeader} />
      </QueryBoundary>
    );
  return (
    <QueryBoundary
      key={identity.id}
      loading="Loading tournament…"
      fallbackHeader={fallbackHeader}
    >
      <ExistingTournament id={identity.id}>{children}</ExistingTournament>
    </QueryBoundary>
  );
}

function ExistingTournament({
  id,
  children,
}: {
  id: number;
  children: ScopeChildren;
}) {
  const { data: tournament } = useTournament(id);
  return typeof children === "function"
    ? children(id, { closed: isTournamentClosed(tournament) })
    : children;
}
