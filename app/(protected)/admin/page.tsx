import PageContentStub from "@/components/PageContentStub";
import ProtectedPage from "@/components/ProtectedPage";

export const metadata = { title: "Administrator | RingReady" };

export default function AdminPage() {
  return (
    <ProtectedPage role="admin">
      <PageContentStub title="Administrator" />
    </ProtectedPage>
  );
}
