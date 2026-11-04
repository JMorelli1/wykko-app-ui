import { PageLayout } from "@/components/PageLayout";
import ProtectedPage from "@/components/ProtectedPage";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Administrator | RingReady" };

export default function AdminPage() {
  return (
    <ProtectedPage role="admin">
      <PageLayout title="Tournament Setup">
        <div style={{ display: "grid", gap: "20px", maxWidth: "700px" }}>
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

          <FormField
            id="start-date"
            label="Start Date"
            type="date"
            required
          />

          <FormField
            id="start-time"
            label="Start Time"
            type="time"
            required
          />

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <Button>Save Tournament</Button>
            <Button variant="secondary">Cancel</Button>
          </div>
        </div>
      </PageLayout>
    </ProtectedPage>
  );
}