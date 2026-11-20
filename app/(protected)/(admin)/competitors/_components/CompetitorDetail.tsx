import { requestMessage } from "@/components/Query/QueryBoundary";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Competitor } from "@/lib/competitors/types";
import { useCompetitor } from "@/lib/competitors/queries";
import type { RegistrationSelection } from "./CompetitorDialog.types";
import { Highlight } from "@/components/Highlight/Highlight";

export function CompetitorSummary({
  competitor,
  subtitle,
}: {
  competitor: Competitor;
  subtitle: string;
}) {
  return (
    <Highlight
      title={`${competitor.firstName} ${competitor.lastName}`}
      subtitle={subtitle}
    />
  );
}

export function useCompetitorDetail(
  { tournamentId, registrationId }: RegistrationSelection,
  busy = false,
) {
  const { data, error, refetch, isFetching } = useCompetitor(
    tournamentId,
    registrationId,
  );

  const feedback = error && (
    <Alert
      title={
        data
          ? "Could not refresh competitor details."
          : "Could not load competitor details."
      }
      message={
        <>
          <p>{requestMessage(error)}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy || isFetching}
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </>
      }
    />
  );

  return {
    competitor: data,
    loading:
      !data && isFetching ? (
        <p role="status">Loading competitor details…</p>
      ) : null,
    feedback,
  };
}
