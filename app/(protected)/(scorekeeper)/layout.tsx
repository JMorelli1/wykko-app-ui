import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SessionBoundary requiredRole="scorekeeper">
      <PageLayout>{children}</PageLayout>
    </SessionBoundary>
  );
};

export default Layout;
