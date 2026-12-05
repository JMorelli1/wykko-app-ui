/**
 * Time zone helpers built on Intl, so the instant an admin selects never depends on the zone of the
 * server or test runner, and a different zone can be supplied later (e.g. a venue time zone picker).
 */

const wallClockFormatters = new Map<string, Intl.DateTimeFormat>();

function wallClockFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = wallClockFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    wallClockFormatters.set(timeZone, formatter);
  }
  return formatter;
}

/** The IANA time zone of this browser, or undefined where it cannot be determined (e.g. on the server). */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** Minutes the zone is ahead of UTC at this instant (negative when behind), including daylight saving. */
export function offsetMinutesAt(utcMs: number, timeZone: string): number {
  const whole = Math.floor(utcMs / 1000) * 1000;
  const wall: Record<string, number> = {};
  for (const part of wallClockFormatter(timeZone).formatToParts(whole)) {
    if (part.type !== "literal") wall[part.type] = Number(part.value);
  }
  const wallAsUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return Math.round((wallAsUtc - whole) / 60_000);
}

export interface ZonedInstant {
  ms: number;
  offsetMinutes: number;
}

const DAY_MS = 86_400_000;

/**
 * Convert a wall-clock time in a zone to the instant it names.
 * - Returns undefined when the time does not exist (skipped by a spring-forward change).
 * - When the time happens twice (fall-back change) the first occurrence is used.
 */
export function zonedWallTimeToInstant(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): ZonedInstant | undefined {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  // The offsets a day either side cover both sides of any daylight saving change.
  const offsets = new Set([
    offsetMinutesAt(wallAsUtc - DAY_MS, timeZone),
    offsetMinutesAt(wallAsUtc + DAY_MS, timeZone),
  ]);
  return [...offsets]
    .map((offsetMinutes) => ({
      ms: wallAsUtc - offsetMinutes * 60_000,
      offsetMinutes,
    }))
    .filter(
      (candidate) =>
        offsetMinutesAt(candidate.ms, timeZone) === candidate.offsetMinutes,
    )
    .sort((a, b) => a.ms - b.ms)[0];
}

/** The wall-clock date (yyyy-mm-dd) and time (HH:mm) an instant shows in a zone, for date and time inputs. */
export function instantToZonedDateTime(
  isoTimestamp: string,
  timeZone: string,
): { date: string; time: string } {
  const wall: Record<string, string> = {};
  for (const part of wallClockFormatter(timeZone).formatToParts(
    Date.parse(isoTimestamp),
  )) {
    if (part.type !== "literal") wall[part.type] = part.value;
  }
  const pad = (value: string, width = 2) => value.padStart(width, "0");
  return {
    date: `${pad(wall.year, 4)}-${pad(wall.month)}-${pad(wall.day)}`,
    time: `${pad(wall.hour)}:${pad(wall.minute)}`,
  };
}

/** "+05:30", "-05:00", "+00:00" */
export function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** e.g. "America/Chicago (CDT, UTC-05:00)" at the given instant. */
export function timeZoneLabel(
  timeZone: string,
  ms: number = Date.now(),
): string {
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "short",
  })
    .formatToParts(ms)
    .find((part) => part.type === "timeZoneName")?.value;
  const offset = `UTC${formatOffset(offsetMinutesAt(ms, timeZone))}`;
  return short && short !== timeZone
    ? `${timeZone} (${short}, ${offset})`
    : `${timeZone} (${offset})`;
}

/** e.g. "Sep 12, 2026, 10:00 AM CDT". Pass a time zone to pin it; by default the browser's is used. */
export function formatStart(isoTimestamp: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(Date.parse(isoTimestamp));
}
