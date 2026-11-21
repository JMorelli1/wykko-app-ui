"use client";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useSession } from "@/components/Session";
import { QueryBoundary } from "@/components/Query/QueryBoundary";
import { useTournament, useTournaments } from "@/lib/tournaments/queries";
import { useTournamentId } from "@/lib/tournaments/useTournamentId";
import { tournamentHref } from "@/lib/tournaments/url";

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
  const id = data[0]?.tournamentId;
  useEffect(() => {
    if (id)
      router.replace(tournamentHref(pathname, params, id), { scroll: false });
  }, [id, params, pathname, router]);
  return (
    <>
      {fallbackHeader}
      {id ? (
        <p role="status">Opening current tournament…</p>
      ) : (
        (empty ?? (
          <p>
            No tournaments yet.{" "}
            <Link href="/overview">Create a tournament</Link> before registering
            competitors.
          </p>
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
  children: ReactNode | ((id: number) => ReactNode);
  empty?: ReactNode;
  fallbackHeader?: ReactNode;
}) {
  const { status } = useSession();
  const hydrated = useSyncExternalStore(subscribe, browser, server);
  if (!hydrated || status !== "ready")
    return (
      <>
        {fallbackHeader}
        <p role="status">Loading tournament workspace…</p>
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
  children: ReactNode | ((id: number) => ReactNode);
  empty?: ReactNode;
  fallbackHeader?: ReactNode;
}) {
  const identity = useTournamentId();
  if (identity.status === "invalid")
    return (
      <>
        {fallbackHeader}
        <p role="alert">
          Invalid tournament link. The tournamentId must be a positive integer.
        </p>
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
  children: ReactNode | ((id: number) => ReactNode);
}) {
  useTournament(id);
  return typeof children === "function" ? children(id) : children;
}
