import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";

export const metadata = { title: "Administrator | RingReady" };

const AdminLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SessionBoundary requiredRole="admin">
      <PageLayout>{children}</PageLayout>
    </SessionBoundary>
  );
};

export default AdminLayout;
