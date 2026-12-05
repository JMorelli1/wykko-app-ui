import type { FieldIssue } from "@/lib/api/errors";
import { formatOffset, zonedWallTimeToInstant } from "./datetime";
import type { CreateTournamentRequest, PatchTournamentRequest } from "./types";

export const MAX_TEXT_LENGTH = 255;

export interface TournamentFormValues {
  name: string;
  venue: string;
  /** From <input type="date">: yyyy-mm-dd */
  date: string;
  /** From <input type="time">: HH:mm */
  time: string;
}

export type TournamentFormField = keyof TournamentFormValues;
export type TournamentFormErrors = Partial<Record<TournamentFormField, string>>;

/** Order used to focus the first field that needs correcting. */
export const FORM_FIELD_ORDER: readonly TournamentFormField[] = [
  "name",
  "venue",
  "date",
  "time",
];

export function tournamentApiFieldErrors(
  fields: FieldIssue[],
): TournamentFormErrors {
  const errors: TournamentFormErrors = {};
  for (const { field, message } of fields) {
    if (field === "name" || field === "venue") errors[field] = message;
    else if (field === "startTimestamp") errors.date = message;
  }
  return errors;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseDate(value: string) {
  const match = DATE_PATTERN.exec(value);
  if (!match) return undefined;
  const [year, month, day] = [
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
  ];
  if (year < 1900) return undefined;
  // Rolling over (e.g. Feb 30 becoming Mar 2) means the date is not real.
  const probe = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day;
  return isReal ? { year, month, day } : undefined;
}

function parseTime(value: string) {
  const match = TIME_PATTERN.exec(value);
  return match
    ? { hour: Number(match[1]), minute: Number(match[2]) }
    : undefined;
}

/** The instant the entered date and time name in this zone, if they name one. Used for the zone label. */
export function selectedInstantMs(
  values: TournamentFormValues,
  timeZone: string,
): number | undefined {
  const date = parseDate(values.date.trim());
  const time = parseTime(values.time.trim());
  if (!date || !time) return undefined;
  return zonedWallTimeToInstant(
    date.year,
    date.month,
    date.day,
    time.hour,
    time.minute,
    timeZone,
  )?.ms;
}

export interface FormValidation {
  errors: TournamentFormErrors;
  /** Present only when every field is valid. */
  request?: CreateTournamentRequest;
}

/** Check the form and, when it is valid, build the agreed request (start as ISO-8601 with an offset). */
export function validateTournamentForm(
  values: TournamentFormValues,
  timeZone: string,
): FormValidation {
  const errors: TournamentFormErrors = {};

  const name = values.name.trim();
  if (!name) errors.name = "Enter a tournament name.";
  else if (name.length > MAX_TEXT_LENGTH)
    errors.name = `Use ${MAX_TEXT_LENGTH} characters or fewer.`;

  const venue = values.venue.trim();
  if (!venue) errors.venue = "Enter a venue.";
  else if (venue.length > MAX_TEXT_LENGTH)
    errors.venue = `Use ${MAX_TEXT_LENGTH} characters or fewer.`;

  const dateText = values.date.trim();
  const timeText = values.time.trim();
  const date = parseDate(dateText);
  const time = parseTime(timeText);

  if (!dateText) errors.date = "Choose a start date.";
  else if (!date) errors.date = "Enter a real date, like 2026-09-12.";

  if (!timeText) errors.time = "Choose a start time.";
  else if (!time) errors.time = "Enter a valid time, like 10:00.";

  let startTimestamp: string | undefined;
  if (date && time) {
    const instant = zonedWallTimeToInstant(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
      timeZone,
    );
    if (!instant) {
      errors.time = `That time doesn’t exist on ${dateText} in ${timeZone} because the clocks move forward. Choose a different time.`;
    } else {
      startTimestamp = `${dateText}T${timeText}:00${formatOffset(instant.offsetMinutes)}`;
    }
  }

  if (Object.keys(errors).length > 0 || !startTimestamp) return { errors };
  return { errors, request: { name, venue, startTimestamp } };
}

/** True when any field differs from where the form started. */
export function tournamentFormChanged(
  initial: TournamentFormValues,
  values: TournamentFormValues,
): boolean {
  return FORM_FIELD_ORDER.some((field) => values[field] !== initial[field]);
}

/**
 * The PATCH body for an edit: only the fields that changed. The start is sent when the date or the
 * time changed, since together they name it.
 */
export function changedTournamentFields(
  initial: TournamentFormValues,
  values: TournamentFormValues,
  request: CreateTournamentRequest,
): PatchTournamentRequest {
  const changes: PatchTournamentRequest = {};
  if (request.name !== initial.name.trim()) changes.name = request.name;
  if (request.venue !== initial.venue.trim()) changes.venue = request.venue;
  if (
    values.date.trim() !== initial.date.trim() ||
    values.time.trim() !== initial.time.trim()
  )
    changes.startTimestamp = request.startTimestamp;
  return changes;
}
