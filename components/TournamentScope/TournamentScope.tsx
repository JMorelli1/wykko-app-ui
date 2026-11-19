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

function ResolveTournament({ empty }: { empty?: ReactNode }) {
  const { data } = useTournaments();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const id = data[0]?.tournamentId;
  useEffect(() => {
    if (id)
      router.replace(tournamentHref(pathname, params, id), { scroll: false });
  }, [id, params, pathname, router]);
  if (!id)
    return (
      empty ?? (
        <p>
          No tournaments yet. <Link href="/overview">Create a tournament</Link>{" "}
          before registering competitors.
        </p>
      )
    );
  return <p role="status">Opening current tournament…</p>;
}

export function TournamentScope({
  children,
  empty,
}: {
  children: ReactNode | ((id: number) => ReactNode);
  empty?: ReactNode;
}) {
  const { status } = useSession();
  const hydrated = useSyncExternalStore(subscribe, browser, server);
  if (!hydrated || status !== "ready")
    return <p role="status">Loading tournament workspace…</p>;
  return (
    <QueryBoundary loading="Loading tournament workspace…">
      <TournamentRoute empty={empty}>{children}</TournamentRoute>
    </QueryBoundary>
  );
}

function TournamentRoute({
  children,
  empty,
}: {
  children: ReactNode | ((id: number) => ReactNode);
  empty?: ReactNode;
}) {
  const identity = useTournamentId();
  if (identity.status === "invalid")
    return (
      <p role="alert">
        Invalid tournament link. The tournamentId must be a positive integer.
      </p>
    );
  if (identity.status === "missing")
    return (
      <QueryBoundary loading="Loading tournaments…">
        <ResolveTournament empty={empty} />
      </QueryBoundary>
    );
  return (
    <QueryBoundary key={identity.id} loading="Loading tournament…">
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
