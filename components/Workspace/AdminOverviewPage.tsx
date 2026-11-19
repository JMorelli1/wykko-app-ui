"use client";
import { useSearchParams } from "next/navigation";
import { parseTournamentId, tournamentHref } from "@/lib/tournaments/url";
import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";
import { LinkButton } from "@/components/ui/link-button";
import TournamentSetup from "@/app/(protected)/(admin)/_components/AdminOverviewPage";
import styles from "./AdminOverviewPage.module.css";

export default function AdminOverviewPage() {
  const params = useSearchParams();
  const identity = parseTournamentId(params);
  return (
    <SessionBoundary requiredRole="admin">
      <PageLayout>
        <nav aria-label="Administrator links" className={styles.actions}>
          <LinkButton
            href={
              identity.status === "valid"
                ? tournamentHref("/tournaments", params, identity.id)
                : "/tournaments"
            }
            variant="outline"
          >
            Manage tournaments
          </LinkButton>
          <LinkButton
            href={
              identity.status === "valid"
                ? tournamentHref("/competitors", params, identity.id)
                : "/competitors"
            }
            variant="outline"
          >
            Competitor roster
          </LinkButton>
        </nav>
        <section
          className={styles.preview}
          aria-labelledby="tournament-setup-title"
        >
          <h1 id="tournament-setup-title">Quick tournament setup</h1>
          <TournamentSetup />
        </section>
      </PageLayout>
    </SessionBoundary>
  );
}
