import { PLACEMENT_POINTS } from "@/lib/scores/placements";
import { ChevronDown } from "lucide-react";
import styles from "./ScoringExplainer.module.css";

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

export function ScoringExplainer() {
  return (
    <details className={styles.explainer}>
      <summary>
        <span className={styles.help} aria-hidden="true">
          ?
        </span>
        How are results calculated?
        <ChevronDown className={styles.chevron} aria-hidden="true" />
      </summary>
      <div className={styles.body}>
        <p>{SCORING_EXPLAINER}</p>
        <ul className={styles.points} aria-label="Points per place">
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
  );
}
