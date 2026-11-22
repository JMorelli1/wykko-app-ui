import { useSuspenseQuery } from "@tanstack/react-query";
import { ReactNode, useCallback, useRef, useState } from "react";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Button } from "@/components/ui/button";
import {
  tournamentRingsOptions,
  useSaveRing,
  useTournament,
} from "@/lib/tournaments/queries";
import type { Ring, RingInput } from "@/lib/tournaments/types";
import { RingDialog } from "./RingDialog";
import styles from "../page.module.css";
import { CommonList, CommonListItem } from "@/components/CommonList";

type Selection = { mode: "add" } | { mode: "edit"; ring: Ring };

export function RingsHeader({
  tournamentName,
  actionBar,
}: {
  tournamentName?: string;
  actionBar?: ReactNode;
}) {
  return (
    <PageContentHeader
      title="Rings"
      eyebrow="Tournament setup"
      description={
        tournamentName && `${tournamentName} · Manage competition spaces`
      }
      actionBar={actionBar}
    />
  );
}

export function RingsPage({ tournamentId }: { tournamentId: number }) {
  const { data: tournament } = useTournament(tournamentId);
  const { data: rings } = useSuspenseQuery(
    tournamentRingsOptions(tournamentId),
  );
  const mutation = useSaveRing(tournamentId);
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
    await mutation.mutateAsync({ input, ringId });
    if (!addButton.current) return;
    close();
    setNotice(ringId === undefined ? "Ring added." : "Ring updated.");
  }

  return (
    <>
      <RingsHeader
        tournamentName={tournament.name}
        actionBar={
          <Button
            type="button"
            ref={addButton}
            onClick={(event) => open({ mode: "add" }, event.currentTarget)}
          >
            Add ring
          </Button>
        }
      />

      <p role="status" className={styles.notice}>
        {notice}
      </p>
      {rings.length === 0 ? (
        <p className={styles.empty}>
          No rings yet. Add the first ring to get started.
        </p>
      ) : (
        <CommonList>
          {rings.map((ring) => (
            <CommonListItem
              key={ring.ringId}
              title={ring.name}
              subtitle={ring.location?.trim()}
              onEdit={(event) =>
                open({ mode: "edit", ring }, event.currentTarget)
              }
            />
          ))}
        </CommonList>
      )}
      {selection && (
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
