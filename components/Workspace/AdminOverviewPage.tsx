import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";
import { LinkButton } from "@/components/ui/link-button";
import TournamentSetup from "@/app/(protected)/(admin)/_components/AdminOverviewPage";
import styles from "./AdminOverviewPage.module.css";

export default function AdminOverviewPage() {
  return (
    <SessionBoundary requiredRole="admin">
      <PageLayout>
        <nav aria-label="Administrator links" className={styles.actions}>
          <LinkButton href="/admin/tournaments" variant="outline">
            Manage tournaments
          </LinkButton>
          <LinkButton href="/competitors" variant="outline">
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
