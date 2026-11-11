import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import styles from "./AdminOverviewPage.module.css";
import { PageLayout } from "../PageLayout";
import { SessionBoundary } from "../Session";

export default function AdminOverviewPage() {
  return (
    <SessionBoundary requiredRole="admin">
      <PageLayout>
        <section
          className={styles.preview}
          aria-labelledby="tournament-preview-title"
        >
          <h1 id="tournament-preview-title">Tournament form preview</h1>
          <p>
            Tournament editing is not available yet. Changes cannot be saved.
          </p>
          <FormField
            id="tournament-name"
            label="Tournament Name"
            placeholder="Enter tournament name"
            required
          />

          <FormField
            id="venue"
            label="Venue"
            placeholder="Enter venue"
            required
          />

          <FormField id="start-date" label="Start Date" type="date" required />

          <FormField id="start-time" label="Start Time" type="time" required />

          <div className={styles.actions}>
            <Button type="button" disabled>
              Save Tournament
            </Button>
            <Button type="button" variant="secondary" disabled>
              Cancel
            </Button>
          </div>
        </section>
      </PageLayout>
    </SessionBoundary>
  );
}
