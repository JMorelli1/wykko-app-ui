import { DisplayCard, type DisplayCardProps } from "@/components/DisplayCard";
import { DisplayCardGrid } from "@/components/DisplayCardGrid";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { holdsRing } from "@/lib/events/status";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import {
  tournamentEventsOptions,
  tournamentRingsOptions,
  useDeleteRing,
  useSaveRing,
  useTournament,
} from "@/lib/tournaments/queries";
import {
  isTournamentClosed,
  type Ring,
  type RingInput,
} from "@/lib/tournaments/types";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DeleteRingDialog } from "./DeleteRingDialog";
import { RingDialog } from "./RingDialog";
import styles from "./RingsPage.module.css";

type Selection = { mode: "add" } | { mode: "edit" | "delete"; ring: Ring };

const ringBadges = {
  unassigned: { label: "Unassigned", variant: "inactive" },
  assigned: { label: "Assigned", variant: "success" },
  inUse: { label: "In use", variant: "info" },
  loading: { label: "Loading status…", variant: "inactive" },
  unavailable: { label: "Status unavailable", variant: "inactive" },
} satisfies Record<string, NonNullable<DisplayCardProps["badge"]>>;

export function RingsHeader({
  actionBar,
  closed = false,
}: {
  actionBar?: ReactNode;
  closed?: boolean;
}) {
  return (
    <PageContentHeader
      title="Rings"
      eyebrow={closed ? "Tournament Closed" : "Tournament setup"}
      description={
        closed ? "Competition spaces (read-only)" : "Manage competition spaces"
      }
      actionBar={actionBar}
    />
  );
}

export function RingsPage({ tournamentId }: { tournamentId: number }) {
  const { data: tournament } = useTournament(tournamentId);
  const closed = isTournamentClosed(tournament);
  const { data: rings } = useSuspenseQuery(
    tournamentRingsOptions(tournamentId),
  );
  const events = useQuery({
    ...tournamentEventsOptions(tournamentId),
    enabled: rings.length > 0,
    refetchOnMount: "always",
  });
  useEffect(() => {
    redirectIfSignedOut(events.error);
  }, [events.error]);
  const saveRing = useSaveRing(tournamentId);
  const deleteRing = useDeleteRing(tournamentId);
  const [selection, setSelection] = useState<Selection>();
  const [notice, setNotice] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoringFocus = useRef(false);

  function open(next: Selection, button: HTMLButtonElement) {
    trigger.current = button;
    restoringFocus.current = false;
    setNotice("");
    setSelection(next);
  }

  function close() {
    restoringFocus.current = true;
    setSelection(undefined);
  }

  const finalFocus = useCallback(() => {
    if (!restoringFocus.current) return false;
    return (
      (trigger.current?.isConnected ? trigger.current : addButton.current) ??
      false
    );
  }, []);

  async function save(input: RingInput) {
    const ringId =
      selection?.mode === "edit" ? selection.ring.ringId : undefined;
    await saveRing.mutateAsync({ input, ringId });
    if (!addButton.current) return;
    close();
    setNotice(ringId === undefined ? "Ring added." : "Ring updated.");
  }

  async function remove(ringId: number) {
    await deleteRing.mutateAsync(ringId);
    if (!addButton.current) return;
    trigger.current = null;
    close();
    setNotice("Ring deleted.");
  }

  return (
    <>
      <RingsHeader
        closed={closed}
        actionBar={
          closed ? undefined : (
            <Button
              type="button"
              ref={addButton}
              onClick={(event) => open({ mode: "add" }, event.currentTarget)}
            >
              Add ring
            </Button>
          )
        }
      />

      <Alert tone="success" message={notice} />
      {rings.length === 0 ? (
        <Alert
          tone="empty"
          message={
            closed
              ? "No rings were configured for this tournament."
              : "No rings yet. Add the first ring to get started."
          }
        />
      ) : (
        <DisplayCardGrid>
          {rings.map((ring) => {
            const location = ring.location?.trim();
            const event = events.data?.find(
              (event) => event.ring?.ringId === ring.ringId && holdsRing(event),
            );
            let badge: DisplayCardProps["badge"] = ringBadges.unassigned;
            if (events.isError) badge = ringBadges.unavailable;
            else if (events.isPending) badge = ringBadges.loading;
            else if (event?.status === "IN_PROGRESS") badge = ringBadges.inUse;
            else if (event) badge = ringBadges.assigned;
            return (
              <DisplayCard
                key={ring.ringId}
                title={ring.name}
                badge={badge}
                fields={[
                  ...(location
                    ? [{ id: "location", label: "Location", value: location }]
                    : []),
                  // The badge explains a loading or unavailable status.
                  {
                    id: "event",
                    label: "Assigned Event",
                    value: event?.name ?? "-",
                  },
                ]}
                actions={
                  closed ? undefined : (
                    <div className={styles.splitButtons}>
                      <Button
                        type="button"
                        variant="secondary"
                        aria-label={`Edit ring: ${ring.name}`}
                        onClick={(event) =>
                          open({ mode: "edit", ring }, event.currentTarget)
                        }
                      >
                        Edit ring
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        aria-label={`Delete ring: ${ring.name}`}
                        onClick={(event) =>
                          open({ mode: "delete", ring }, event.currentTarget)
                        }
                      >
                        Delete ring
                      </Button>
                    </div>
                  )
                }
              />
            );
          })}
        </DisplayCardGrid>
      )}
      {!closed && selection?.mode === "delete" && (
        <DeleteRingDialog
          ringName={selection.ring.name}
          onDelete={() => remove(selection.ring.ringId)}
          onClose={close}
          finalFocus={finalFocus}
        />
      )}
      {!closed && selection && selection.mode !== "delete" && (
        <RingDialog
          tournamentName={tournament.name}
          ring={selection.mode === "edit" ? selection.ring : undefined}
          onSave={save}
          onClose={close}
          finalFocus={finalFocus}
        />
      )}
    </>
  );
}
