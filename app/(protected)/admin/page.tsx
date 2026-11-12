import PageContentStub from "@/components/PageContentStub";
import ProtectedPage from "@/components/ProtectedPage";
import { LinkButton } from "@/components/ui/link-button";

export const metadata = { title: "Administrator | RingReady" };

export default function AdminPage() {
  return (
    <ProtectedPage role="admin">
      <PageContentStub title="Administrator">
        <LinkButton href="/admin/tournaments">Manage tournaments</LinkButton>
      </PageContentStub>
    </ProtectedPage>
  );
}
