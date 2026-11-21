import { useSuspenseQuery } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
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

type Selection = { mode: "add" } | { mode: "edit"; ring: Ring };

export function RingsHeader({ tournamentName }: { tournamentName?: string }) {
  return (
    <PageContentHeader
      title="Rings"
      eyebrow="Tournament setup"
      description={
        tournamentName && `${tournamentName} · Manage competition spaces`
      }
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
    <section>
      <RingsHeader tournamentName={tournament.name} />
      <Button
        type="button"
        className={styles.add}
        ref={addButton}
        onClick={(event) => open({ mode: "add" }, event.currentTarget)}
      >
        Add ring
      </Button>
      <p role="status" className={styles.notice}>
        {notice}
      </p>
      {rings.length === 0 ? (
        <p className={styles.empty}>
          No rings yet. Add the first ring to get started.
        </p>
      ) : (
        <ul className={styles.rings} aria-label="Rings">
          {rings.map((ring) => {
            const reference = `R-${String(ring.ringId).padStart(3, "0")}`;
            return (
              <li key={ring.ringId} className={styles.card}>
                <div className={styles.summary}>
                  {/* <span className={styles.mat} aria-hidden="true">
                    <span className={styles.matBoundary}>
                      <span className={styles.matFloor} />
                    </span>
                  </span> */}
                  <div className={styles.details}>
                    <div className={styles.heading}>
                      <h2 className={styles.name}>{ring.name}</h2>
                      <span className={styles.reference}>{reference}</span>
                    </div>
                    {ring.location?.trim() && (
                      <p className={styles.location}>{ring.location}</p>
                    )}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className={styles.edit}
                  aria-label={`Edit ring: ${ring.name}, ${reference}`}
                  onClick={(event) =>
                    open({ mode: "edit", ring }, event.currentTarget)
                  }
                >
                  Edit ring
                </Button>
              </li>
            );
          })}
        </ul>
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
    </section>
  );
}
