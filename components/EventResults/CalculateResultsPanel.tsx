"use client";

import { Check, ChevronDown, ChevronRight, Trophy } from "lucide-react";
import type { Ref } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import styles from "./CalculateResultsPanel.module.css";

/*
 * Mirrors the API's StandingsCalculator: each judge awards 10/8/6/4 points to
 * their four highest raw scores; totals are averaged across judges.
 */
export const PLACEMENT_POINTS = [10, 8, 6, 4] as const;

export const SCORING_EXPLAINER =
  "Each judge's four highest scores earn placement points. A competitor's points from every judge are added together, then averaged across the judges. The highest average wins. Equal totals share a place, and only the top four places are awarded.";

const EXAMPLE = [
  { judge: 1, place: "1st", points: 10 },
  { judge: 2, place: "2nd", points: 8 },
  { judge: 3, place: "1st", points: 10 },
];
const exampleTotal = EXAMPLE.reduce((sum, { points }) => sum + points, 0);
const exampleAverage = (exampleTotal / EXAMPLE.length).toFixed(2);

const ordinalPlaces = ["1st", "2nd", "3rd", "4th"];

export type ReadinessCheck = { label: string; met: boolean };

export function CalculateResultsPanel({
  headingRef,
  subtitle,
  entryCount,
  judgeCount,
  scoreCount,
  checks,
  pending,
  disabled,
  error,
  onCalculate,
}: {
  headingRef?: Ref<HTMLHeadingElement>;
  subtitle?: string;
  entryCount: number;
  judgeCount: number;
  scoreCount: number;
  checks: ReadinessCheck[];
  pending: boolean;
  disabled: boolean;
  error?: unknown;
  onCalculate: () => void;
}) {
  const ready = checks.every((check) => check.met);
  const expected = entryCount * judgeCount;

  return (
    <section
      className={styles.panel}
      aria-labelledby="calculate-results-heading"
    >
      <div className={styles.heading}>
        <p className={styles.eyebrow} data-ready={ready}>
          {ready ? "Ready to calculate" : "Not ready yet"}
        </p>
        <h2 id="calculate-results-heading" ref={headingRef} tabIndex={-1}>
          Calculate results
        </h2>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>

      <div className={styles.stats}>
        <div className={styles.band}>
          <Trophy aria-hidden="true" />
        </div>
        <dl className={styles.tiles}>
          <div>
            <dt>Competitors</dt>
            <dd>{entryCount}</dd>
          </div>
          <div>
            <dt>Judges</dt>
            <dd>{judgeCount}</dd>
          </div>
          <div>
            <dt>Scores</dt>
            <dd>
              {scoreCount}
              <span className={styles.of}> / {expected}</span>
            </dd>
          </div>
        </dl>
      </div>

      <ul className={styles.checklist} aria-label="Readiness checks">
        {checks.map((check) => (
          <li key={check.label} data-met={check.met}>
            <span className={styles.checkIcon} aria-hidden="true">
              {check.met && <Check />}
            </span>
            <span className={styles.checkLabel}>{check.label}</span>
            <span className={check.met ? styles.visuallyHidden : styles.notYet}>
              {check.met ? "Done" : "Not yet"}
            </span>
          </li>
        ))}
      </ul>

      <details className={styles.explainer}>
        <summary>
          <span className={styles.help} aria-hidden="true">
            ?
          </span>
          How are results calculated?
          <ChevronDown className={styles.chevron} aria-hidden="true" />
        </summary>
        <div className={styles.explainerBody}>
          <p>{SCORING_EXPLAINER}</p>
          <ul className={styles.example} aria-label="Points per place">
            {PLACEMENT_POINTS.map((points, index) => (
              <li key={points}>
                <span>{ordinalPlaces[index]}</span>
                <strong>{points} pts</strong>
              </li>
            ))}
          </ul>
          <p className={styles.exampleTitle}>Example with 3 judges</p>
          <ul className={styles.exampleSteps}>
            {EXAMPLE.map(({ judge, place, points }) => (
              <li key={judge}>
                Judge {judge}: {place} → {points}
              </li>
            ))}
          </ul>
          <p>
            {exampleTotal} total points ÷ {EXAMPLE.length} judges ={" "}
            <strong>{exampleAverage} average points</strong>
          </p>
        </div>
      </details>

      {pending && <Alert tone="loading" message="Calculating results…" />}
      {error !== undefined && error !== null && (
        <Alert
          title="Unable to calculate results."
          message={error instanceof Error ? error.message : "Please try again."}
        />
      )}

      <div className={styles.cta}>
        <Button
          size="lg"
          className={styles.ctaButton}
          disabled={disabled}
          onClick={onCalculate}
        >
          {pending ? "Calculating…" : "Calculate results"}
          {!pending && <ChevronRight aria-hidden="true" />}
        </Button>
        <p className={styles.note}>
          You can edit scores and recalculate until results are posted, or after
          unposting them.
        </p>
      </div>
    </section>
  );
}
