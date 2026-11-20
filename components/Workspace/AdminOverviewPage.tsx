"use client";

import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageContentHeader } from "@/components/PageContentHeader";
import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";
import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import { Button } from "@/components/ui/button";
import { useTournament } from "@/lib/tournaments/queries";
import { tournamentHref } from "@/lib/tournaments/url";
import { TournamentCreationDialog } from "./TournamentCreationDialog";
import styles from "./AdminOverviewPage.module.css";

export default function AdminOverviewPage() {
  return (
    <SessionBoundary requiredRole="admin">
      <PageLayout>
        <TournamentScope empty={<EmptyTournamentOverview />}>
          {(id) => <SelectedTournamentOverview tournamentId={id} />}
        </TournamentScope>
      </PageLayout>
    </SessionBoundary>
  );
}

function EmptyTournamentOverview() {
  const [creating, setCreating] = useState(false);
  const createButton = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const params = useSearchParams();

  return (
    <>
      <PageContentHeader
        title="Let's set up your tournament"
        eyebrow="Tournament Setup"
        description="Start with a name and date. Add competitors, events, rings, and judge panels as you go."
      />
      <section className={styles.subContent}>
        <div className={styles.notice}>
          <div className={styles.noticeHeader}>
            <h2>Your next tournament starts here</h2>
            <p>
              Create a tournament to begin registering competitors and preparing
              events.
            </p>
          </div>
          <Button
            ref={createButton}
            type="button"
            onClick={() => setCreating(true)}
          >
            Create Tournament
          </Button>
        </div>
      </section>
      {creating && (
        <TournamentCreationDialog
          onClose={() => setCreating(false)}
          finalFocus={createButton}
          onCreated={(id) =>
            router.replace(tournamentHref("/overview", params, id), {
              scroll: false,
            })
          }
        />
      )}
    </>
  );
}

function SelectedTournamentOverview({
  tournamentId,
}: {
  tournamentId: number;
}) {
  const { data: tournament } = useTournament(tournamentId);

  return (
    <PageContentHeader title={tournament.name} eyebrow="Tournament Setup" />
  );
}
