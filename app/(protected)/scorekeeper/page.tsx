import ScorekeeperLayout from "../(scorekeeper)/_components/ScorekeeperLayout";
import ScorekeeperOverviewPage from "../(scorekeeper)/_components/ScorekeeperOverviewPage";

export const metadata = { title: "Scorekeeper | RingReady" };

/** Retain the scorekeeper workspace URL while the shared overview is introduced. */
export default function ScorekeeperPage() {
  return (
    <ScorekeeperLayout>
      <ScorekeeperOverviewPage />
    </ScorekeeperLayout>
  );
}
