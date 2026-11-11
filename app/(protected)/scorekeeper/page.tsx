import PageContentStub from "@/components/PageContentStub";
import ProtectedPage from "@/components/ProtectedPage";
import { LinkButton } from "@/components/ui/link-button";

export const metadata = { title: "Scorekeeper | RingReady" };

export default function ScorekeeperPage() {
  return (
    <ProtectedPage role="scorekeeper">
      <PageContentStub title="Scorekeeper">
        <LinkButton href="/scorekeeper/tournaments">View tournaments</LinkButton>
      </PageContentStub>
    </ProtectedPage>
  );
}