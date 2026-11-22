import { PageContentHeader } from "@/components/PageContentHeader";
import type { ReactNode } from "react";

export function CompetitorsHeader({
  extraActions,
  actionBar,
}: {
  extraActions?: ReactNode;
  actionBar?: ReactNode;
}) {
  return (
    <PageContentHeader
      eyebrow="TOURNAMENT SETUP"
      title="Competitors"
      description="Manage registrations for the current tournament."
      extraActions={extraActions}
      actionBar={actionBar}
    />
  );
}
