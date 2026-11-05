import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

export default function AdminOverviewPage() {
  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <FormField
        id="tournament-name"
        label="Tournament Name"
        placeholder="Enter tournament name"
        required
      />

      <FormField id="venue" label="Venue" placeholder="Enter venue" required />

      <FormField id="start-date" label="Start Date" type="date" required />

      <FormField id="start-time" label="Start Time" type="time" required />

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
        <Button>Save Tournament</Button>
        <Button variant="secondary">Cancel</Button>
      </div>
    </div>
  );
}
