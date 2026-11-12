import { Suspense } from "react";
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
  return (
    <ProtectedPage role="scorekeeper">
      <Suspense fallback={<div>Loading tournament...</div>}>
        <TournamentContent
          params={params}
          searchParams={searchParams}
        />
      </Suspense>
    </ProtectedPage>
  );
}

async function TournamentContent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;

  return (
    <TournamentDetails
      id={id}
      justCreated={created === "1"}
    />
  );
}