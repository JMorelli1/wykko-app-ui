"use client";

import { PageContentHeader } from "@/components/PageContentHeader";
import { Button } from "@/components/ui/button";
import { tournamentHref } from "@/lib/tournaments/url";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { TournamentCreationDialog } from "@/components/TournamentCreationDialog";

import styles from "./EmptyTournamentOverview.module.css";

export function EmptyTournamentOverview() {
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
          onCreated={({ tournamentId }) =>
            router.replace(tournamentHref("/overview", params, tournamentId), {
              scroll: false,
            })
          }
        />
      )}
    </>
  );
}
