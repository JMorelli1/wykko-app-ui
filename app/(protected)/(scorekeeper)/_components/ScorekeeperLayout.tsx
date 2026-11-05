import { PageLayout } from "@/components/PageLayout";
import { SessionBoundary } from "@/components/Session";

export const metadata = { title: "Scorekeeper | RingReady" };

const ScorekeeperLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SessionBoundary requiredRole="scorekeeper">
      <PageLayout>{children}</PageLayout>
    </SessionBoundary>
  );
};

export default ScorekeeperLayout;
