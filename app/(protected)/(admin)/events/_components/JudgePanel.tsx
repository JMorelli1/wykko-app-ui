import { useState } from "react";
import { Pencil } from "lucide-react";
import type { SavedEvent } from "@/lib/events/client";
import { Button } from "@/components/ui/button";
import styles from "../page.module.css";
import { EditJudgePanelDialog } from "./EditJudgePanelDialog";

export function JudgePanel({
  event,
  onSave,
  finalFocus,
}: {
  event: SavedEvent;
  onSave: (judgeCount: number) => Promise<void>;
  finalFocus: () => HTMLElement | false;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <>
      <section
        className={styles.judgePanel}
        aria-labelledby="judge-panel-heading"
      >
        <div className={styles.judgePanelTop}>
          <div className={styles.judgePanelMetric}>
            <strong>{event.judgeCount}</strong>
            <div>
              <h2 id="judge-panel-heading">Judge positions</h2>
              <p>{event.name}</p>
            </div>
          </div>
          <Button
            className={styles.judgeEditButton}
            variant="outline"
            onClick={() => setEditing(true)}
          >
            <Pencil size={16} aria-hidden="true" />
            Edit panel
          </Button>
        </div>
        <div className={styles.judgeGrid}>
          {Array.from(
            { length: event.judgeCount },
            (_, index) => index + 1,
          ).map((position) => (
            <article className={styles.judgeTile} key={position}>
              <span className={styles.judgeTileNumber}>{position}</span>
              <strong>Judge {position}</strong>
              <small>{event.name}</small>
            </article>
          ))}
        </div>
      </section>
      <p className={styles.judgePanelHint}>
        Positions follow chair order. A scorekeeper records the scores supplied
        by each judge.
      </p>
      {editing && (
        <EditJudgePanelDialog
          event={event}
          onSave={onSave}
          onClose={() => setEditing(false)}
          finalFocus={finalFocus}
        />
      )}
    </>
  );
}
