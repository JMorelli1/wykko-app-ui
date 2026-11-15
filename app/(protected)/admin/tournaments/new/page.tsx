import ProtectedPage from "@/components/ProtectedPage";
import TournamentForm from "@/components/TournamentForm";

export const metadata = { title: "Create tournament | RingReady" };

export default function NewTournamentPage() {
  return (
    <ProtectedPage role="admin">
      <TournamentForm />
    </ProtectedPage>
  );
}
