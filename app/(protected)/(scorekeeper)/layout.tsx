import ScorekeeperLayout from "./_components/ScorekeeperLayout";

export const metadata = { title: "Scorekeeper | RingReady" };

const layout = ({ children }: { children: React.ReactNode }) => {
  return <ScorekeeperLayout>{children}</ScorekeeperLayout>;
};

export default layout;
