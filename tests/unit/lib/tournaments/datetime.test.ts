import {
  formatOffset,
  formatStart,
  instantToZonedDateTime,
  timeZoneLabel,
  zonedWallTimeToInstant,
} from "@/lib/tournaments/datetime";
import {
  changedTournamentFields,
  selectedInstantMs,
  tournamentFormChanged,
  validateTournamentForm,
} from "@/lib/tournaments/form";
import { tournamentSchema } from "@/lib/tournaments/types";
import { plain } from "@/tests/helpers";
import { describe, expect, test } from "vitest";

const form = (
  date: string,
  time: string,
  timeZone: string,
  name = "Sunshine Classic",
  venue = "Jinks Middle School",
) => validateTournamentForm({ name, venue, date, time }, timeZone);

/** The wall-clock time an instant shows in a zone, e.g. "2026-09-12 10:30". */
function wallClock(ms: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(ms)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

describe("start date and time contract", () => {
  test.each([
    [
      "America/Chicago",
      "2026-09-12",
      "10:00",
      "2026-09-12T10:00:00-05:00",
      "2026-09-12T15:00:00.000Z",
    ],
    [
      "America/New_York",
      "2026-01-15",
      "09:30",
      "2026-01-15T09:30:00-05:00",
      "2026-01-15T14:30:00.000Z",
    ],
    [
      "America/Chicago",
      "2026-09-12",
      "00:00",
      "2026-09-12T00:00:00-05:00",
      "2026-09-12T05:00:00.000Z",
    ],
    [
      "America/Chicago",
      "2026-09-12",
      "23:59",
      "2026-09-12T23:59:00-05:00",
      "2026-09-13T04:59:00.000Z",
    ],
    [
      "Asia/Kolkata",
      "2026-09-12",
      "20:30",
      "2026-09-12T20:30:00+05:30",
      "2026-09-12T15:00:00.000Z",
    ],
    [
      "America/St_Johns",
      "2026-07-01",
      "10:00",
      "2026-07-01T10:00:00-02:30",
      "2026-07-01T12:30:00.000Z",
    ],
    [
      "Pacific/Auckland",
      "2026-09-12",
      "10:00",
      "2026-09-12T10:00:00+12:00",
      "2026-09-11T22:00:00.000Z",
    ],
    [
      "Australia/Lord_Howe",
      "2026-01-10",
      "12:00",
      "2026-01-10T12:00:00+11:00",
      "2026-01-10T01:00:00.000Z",
    ],
    [
      "America/Phoenix",
      "2026-03-08",
      "02:30",
      "2026-03-08T02:30:00-07:00",
      "2026-03-08T09:30:00.000Z",
    ],
    [
      "UTC",
      "2026-09-12",
      "15:00",
      "2026-09-12T15:00:00+00:00",
      "2026-09-12T15:00:00.000Z",
    ],
  ])(
    "%s %s %s is sent as %s, the same instant (%s)",
    (zone, date, time, sent, utc) => {
      const { errors, request } = form(date, time, zone);
      expect(errors).toEqual({});
      expect(request?.startTimestamp).toBe(sent);
      // The offset in the request names exactly the instant that was selected.
      expect(new Date(request!.startTimestamp).toISOString()).toBe(utc);
      expect(selectedInstantMs({ name: "", venue: "", date, time }, zone)).toBe(
        Date.parse(utc),
      );
    },
  );

  test("a clock change never shifts the selected instant: every valid half hour of 2026 reads back as typed", () => {
    for (const zone of [
      "America/New_York",
      "Europe/London",
      "Australia/Lord_Howe",
    ]) {
      for (let month = 1; month <= 12; month++) {
        for (let day = 1; day <= 28; day++) {
          for (let hour = 0; hour < 24; hour++) {
            const date = `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const time = `${String(hour).padStart(2, "0")}:30`;
            const { request } = form(date, time, zone);
            if (!request) continue; // an hour skipped by a clock change, covered below
            expect(wallClock(Date.parse(request.startTimestamp), zone)).toBe(
              `${date} ${time}`,
            );
          }
        }
      }
    }
  }, 120000);

  test("a time skipped when clocks move forward is rejected, not silently moved", () => {
    const { errors, request } = form("2026-03-08", "02:30", "America/New_York");
    expect(request).toBeUndefined();
    expect(errors.time).toContain("doesn’t exist");
    expect(errors.time).toContain("America/New_York");
    expect(
      form("2026-03-08", "01:59", "America/New_York").request,
    ).toBeDefined();
    expect(
      form("2026-03-08", "03:00", "America/New_York").request,
    ).toBeDefined();
    expect(
      form("2026-03-29", "01:30", "Europe/London").request,
    ).toBeUndefined();
  });

  test("a time that happens twice when clocks move back uses the first occurrence", () => {
    expect(
      form("2026-11-01", "01:30", "America/New_York").request?.startTimestamp,
    ).toBe("2026-11-01T01:30:00-04:00");
    expect(
      form("2026-10-25", "01:30", "Europe/London").request?.startTimestamp,
    ).toBe("2026-10-25T01:30:00+01:00");
    expect(
      zonedWallTimeToInstant(2026, 11, 1, 1, 30, "America/New_York")?.ms,
    ).toBe(Date.parse("2026-11-01T05:30:00Z"));
  });
});

describe("form validation", () => {
  test("every required field is reported and no request is built", () => {
    const { errors, request } = validateTournamentForm(
      { name: "  ", venue: "", date: "", time: "" },
      "UTC",
    );
    expect(request).toBeUndefined();
    expect(errors).toEqual({
      name: "Enter a tournament name.",
      venue: "Enter a venue.",
      date: "Choose a start date.",
      time: "Choose a start time.",
    });
  });

  test.each([
    "2026-02-30",
    "2026-13-45",
    "2026-9-1",
    "20260912",
    "abcd",
    "1800-01-01",
  ])("rejects the invalid date %s", (date) => {
    const { errors, request } = form(date, "10:00", "UTC");
    expect(request).toBeUndefined();
    expect(errors.date).toBe("Enter a real date, like 2026-09-12.");
  });

  test.each(["25:00", "10:60", "1:00", "10", "ab:cd", "10:00:30"])(
    "rejects the invalid time %s",
    (time) => {
      const { errors, request } = form("2026-09-12", time, "UTC");
      expect(request).toBeUndefined();
      expect(errors.time).toBe("Enter a valid time, like 10:00.");
    },
  );

  test("trims names and venues and limits their length to what the API accepts", () => {
    expect(
      form("2026-09-12", "10:00", "UTC", "  Sunshine Classic ", " Gym  ")
        .request,
    ).toMatchObject({
      name: "Sunshine Classic",
      venue: "Gym",
    });
    const { errors } = form(
      "2026-09-12",
      "10:00",
      "UTC",
      "x".repeat(256),
      "y".repeat(256),
    );
    expect(errors.name).toBe("Use 255 characters or fewer.");
    expect(errors.venue).toBe("Use 255 characters or fewer.");
    expect(
      form("2026-09-12", "10:00", "UTC", "x".repeat(255), "y".repeat(255))
        .errors,
    ).toEqual({});
  });

  test("an incomplete date and time does not select an instant", () => {
    expect(
      selectedInstantMs(
        { name: "", venue: "", date: "nope", time: "10:00" },
        "UTC",
      ),
    ).toBeUndefined();
    expect(
      selectedInstantMs(
        { name: "", venue: "", date: "2026-09-12", time: "" },
        "UTC",
      ),
    ).toBeUndefined();
  });
});

describe("display", () => {
  test("shows a saved UTC instant in the chosen zone with its abbreviation", () => {
    expect(plain(formatStart("2026-09-12T15:00:00Z", "America/Chicago"))).toBe(
      "Sep 12, 2026, 10:00 AM CDT",
    );
    expect(plain(formatStart("2026-11-01T06:30:00Z", "America/New_York"))).toBe(
      "Nov 1, 2026, 1:30 AM EST",
    );
  });

  test("names the zone with its offset on the date in question", () => {
    expect(
      timeZoneLabel("America/Chicago", Date.parse("2026-09-12T15:00:00Z")),
    ).toBe("America/Chicago (CDT, UTC-05:00)");
    expect(
      timeZoneLabel("America/Chicago", Date.parse("2026-01-12T15:00:00Z")),
    ).toBe("America/Chicago (CST, UTC-06:00)");
    expect(timeZoneLabel("UTC", 0)).toBe("UTC (UTC+00:00)");
  });

  test.each([
    [0, "+00:00"],
    [-300, "-05:00"],
    [330, "+05:30"],
    [-150, "-02:30"],
  ])("formats an offset of %i minutes as %s", (minutes, text) => {
    expect(formatOffset(minutes)).toBe(text);
  });
});

describe("API response shape", () => {
  test("accepts a saved tournament and keeps its UTC timestamp unchanged", () => {
    const body = {
      tournamentId: 7,
      name: "A",
      venue: "B",
      startTimestamp: "2026-09-12T15:00:00Z",
    };
    expect(tournamentSchema.parse(body)).toEqual(body);
  });

  test.each([
    {
      tournamentId: "7",
      name: "A",
      venue: "B",
      startTimestamp: "2026-09-12T15:00:00Z",
    },
    { tournamentId: 7, name: "A", venue: "B", startTimestamp: "not a date" },
    { tournamentId: 7, name: "A", startTimestamp: "2026-09-12T15:00:00Z" },
  ])("rejects a malformed tournament %j", (body) => {
    expect(tournamentSchema.safeParse(body).success).toBe(false);
  });
});

describe("instantToZonedDateTime", () => {
  test.each([
    ["2026-09-12T15:00:00Z", "America/Chicago", "2026-09-12", "10:00"],
    ["2026-01-12T15:00:00Z", "America/Chicago", "2026-01-12", "09:00"],
    ["2026-09-12T15:00:00Z", "Asia/Kolkata", "2026-09-12", "20:30"],
    ["2026-09-12T23:30:00Z", "Asia/Tokyo", "2026-09-13", "08:30"],
    ["2026-09-12T00:05:00Z", "UTC", "2026-09-12", "00:05"],
  ])("%s in %s shows %s %s", (iso, zone, date, time) => {
    expect(instantToZonedDateTime(iso, zone)).toEqual({ date, time });
  });

  test("round-trips through the form back to the same instant", () => {
    const iso = "2026-11-01T06:30:00Z"; // 01:30 CDT, before the fall-back repeat
    const values = instantToZonedDateTime(iso, "America/Chicago");
    const { request } = form(values.date, values.time, "America/Chicago");
    expect(Date.parse(request!.startTimestamp)).toBe(Date.parse(iso));
  });
});

describe("changedTournamentFields", () => {
  const initial = {
    name: "Sunshine Classic",
    venue: "Jinks Middle School",
    date: "2026-09-12",
    time: "10:00",
  };
  const patch = (values: typeof initial) =>
    changedTournamentFields(
      initial,
      values,
      validateTournamentForm(values, "America/Chicago").request!,
    );

  test("sends nothing when nothing changed, ignoring added whitespace", () => {
    expect(patch(initial)).toEqual({});
    expect(patch({ ...initial, name: " Sunshine Classic  " })).toEqual({});
  });

  test("sends only the trimmed name or venue that changed", () => {
    expect(patch({ ...initial, name: " Fall Classic " })).toEqual({
      name: "Fall Classic",
    });
    expect(patch({ ...initial, venue: "Gym" })).toEqual({ venue: "Gym" });
  });

  test.each([
    [{ date: "2026-09-13" }, "2026-09-13T10:00:00-05:00"],
    [{ time: "11:15" }, "2026-09-12T11:15:00-05:00"],
  ])("sends the start when %j changed", (change, startTimestamp) => {
    expect(patch({ ...initial, ...change })).toEqual({ startTimestamp });
  });

  test("tournamentFormChanged notices any edit", () => {
    expect(tournamentFormChanged(initial, initial)).toBe(false);
    expect(tournamentFormChanged(initial, { ...initial, time: "10:01" })).toBe(
      true,
    );
  });
});
