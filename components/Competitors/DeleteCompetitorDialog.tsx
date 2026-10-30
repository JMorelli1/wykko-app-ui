"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Competitor } from "@/lib/competitors/types";
import styles from "./Competitors.module.css";

type Props = {
  competitor: Competitor;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

export default function DeleteCompetitorDialog({ competitor, onConfirm, onCancel }: Props) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setDeleting(true);
    setError(undefined);
    try {
      await onConfirm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Deletion failed. Try again.");
    } finally {
      inFlight.current = false;
      setDeleting(false);
    }
  }

  return (
    <div role="alertdialog" aria-labelledby="delete-title" aria-describedby="delete-description" className={styles.warning}>
      <h2 id="delete-title">Delete {competitor.firstName} {competitor.lastName}?</h2>
      <p id="delete-description">This removes their event entries and match participation. Deletion is blocked once an associated event has scores or posted results.</p>
      {error && <Alert title="Unable to delete registration" message={error} />}
      <div className={styles.actions}>
        <Button variant="outline" type="button" disabled={deleting} onClick={onCancel}>Cancel</Button>
        <Button variant="destructive" type="button" disabled={deleting} onClick={() => void confirm()}>
          {deleting ? "Deleting…" : "Confirm deletion"}
        </Button>
      </div>
    </div>
  );
}
