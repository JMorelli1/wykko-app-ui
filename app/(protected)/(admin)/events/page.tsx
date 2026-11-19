import { TournamentScope } from "@/components/TournamentScope/TournamentScope";
import PageContentStub from "@/components/PageContentStub";

export default function EventsPage() {
  return (
    <TournamentScope>
      <PageContentStub
        title="Admin Events Page"
        msg="Your admin events content will appear here when it’s ready."
      />
    </TournamentScope>
  );
}
