import { LinkButton } from "@/components/ui/link-button";

export const metadata = { title: "Events | RingReady" };

export default function EventsPage() {
  return (
    <section>
      <h1>Events</h1>
      <p>Select a tournament to manage its events.</p>
      <LinkButton href="/admin/tournaments">Choose a tournament</LinkButton>
    </section>
  );
}
