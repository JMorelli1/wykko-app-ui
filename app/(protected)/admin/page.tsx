import AdminLayout from "../(admin)/_components/AdminLayout";
import AdminOverviewPage from "../(admin)/_components/AdminOverviewPage";
import ProtectedPage from "@/components/ProtectedPage";
import { LinkButton } from "@/components/ui/link-button";

export const metadata = { title: "Administrator | RingReady" };

export default function AdminPage() {
  return (
    <ProtectedPage role="admin">
      <AdminLayout>
        <nav aria-label="Administrator links" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
          <LinkButton href="/admin/tournaments" variant="outline">Manage tournaments</LinkButton>
          <LinkButton href="/competitors" variant="outline">Competitor roster</LinkButton>
        </nav>
        <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 16 }}>Administrator</h1>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 16 }}>Quick tournament setup</h2>
        <AdminOverviewPage />
      </AdminLayout>
    </ProtectedPage>
  );
}