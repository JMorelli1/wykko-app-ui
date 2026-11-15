import ProtectedPage from "@/components/ProtectedPage";
import TournamentList from "@/components/TournamentList";

export const metadata = { title: "Tournaments | RingReady" };

export default function TournamentsPage() {
  return (
    <ProtectedPage role="scorekeeper">
        <TournamentList />
    </ProtectedPage>
  );
}