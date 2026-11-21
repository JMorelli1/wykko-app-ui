import { PageContentHeader } from "@/components/PageContentHeader";
import type { ReactNode } from "react";

export function CompetitorsHeader({ actions }: { actions?: ReactNode }) {
  return (
    <PageContentHeader
      eyebrow="TOURNAMENT SETUP"
      title="Competitors"
      description="Manage registrations for the current tournament."
      actions={actions}
    />
  );
}
