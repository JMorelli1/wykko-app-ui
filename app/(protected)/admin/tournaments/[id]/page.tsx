import ProtectedPage from "@/components/ProtectedPage";
import TournamentDetails from "@/components/TournamentDetails";

export const metadata = { title: "Tournament | RingReady" };

export default async function TournamentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  return (
    <ProtectedPage role="admin">
      <TournamentDetails id={id} justCreated={created === "1"} />
    </ProtectedPage>
  );
}