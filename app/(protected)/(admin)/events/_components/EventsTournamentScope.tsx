"use client";

import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import Link from "next/link";
import {
    TournamentScope,
    type ScopeChildren,
} from "../../_components/TournamentScope";

/** TournamentScope with the events pages' fallback header and empty state. */
export function EventsTournamentScope({
  children,
}: {
  children: ScopeChildren;
}) {
  return (
    <TournamentScope
      fallbackHeader={<PageContentHeader title="Tournament events" />}
      empty={
        <Alert
          tone="empty"
          message="No tournaments yet."
          action={
            <>
              <Link href="/overview">Create a tournament</Link> before adding
              events.
            </>
          }
        />
      }
    >
      {children}
    </TournamentScope>
  );
}
