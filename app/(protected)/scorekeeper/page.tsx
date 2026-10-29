import PageContentStub from "@/components/PageContentStub";
import ProtectedPage from "@/components/ProtectedPage";

export const metadata = { title: "Scorekeeper | RingReady" };

export default function ScorekeeperPage() {
  return (
    <ProtectedPage role="scorekeeper">
      <PageContentStub title="Scorekeeper" />
    </ProtectedPage>
  );
}
