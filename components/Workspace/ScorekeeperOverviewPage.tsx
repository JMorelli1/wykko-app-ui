import { LinkButton } from "@/components/ui/link-button";
import PageContentStub from "@/components/PageContentStub";
import { PageLayout } from "../PageLayout";
import { SessionBoundary } from "../Session";

export default function ScorekeeperOverviewPage() {
  return (
    <SessionBoundary requiredRole="scorekeeper">
      <PageLayout>
        <PageContentStub
          title="Scorekeeper Overview Page"
          msg="Your scorekeeper overview will appear here when it’s ready."
        />
        <LinkButton href="/scorekeeper/tournaments">
          View tournaments
        </LinkButton>
      </PageLayout>
    </SessionBoundary>
  );
}
