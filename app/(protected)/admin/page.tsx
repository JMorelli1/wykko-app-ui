import AdminLayout from "../(admin)/_components/AdminLayout";
import AdminOverviewPage from "../(admin)/_components/AdminOverviewPage";

export const metadata = { title: "Administrator | RingReady" };

/** Retain the administrator workspace URL while the shared overview is introduced. */
export default function AdminPage() {
  return (
    <AdminLayout>
      <AdminOverviewPage />
    </AdminLayout>
  );
}
