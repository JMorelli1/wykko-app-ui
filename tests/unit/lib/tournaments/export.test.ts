import {
  attachmentFilename,
  downloadTournamentResults,
} from "@/lib/tournaments/export";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const click = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  click.mockReset();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    click(this.download, this.href);
  });
  URL.createObjectURL = vi.fn(() => "blob:results");
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test.each([
  [`attachment; filename="Fall.xlsx"`, "Fall.xlsx"],
  [`attachment; filename=Fall.xlsx`, "Fall.xlsx"],
  [
    `attachment; filename="Fall_.xlsx"; filename*=UTF-8''F%C3%BCll.xlsx`,
    "Füll.xlsx",
  ],
  [null, undefined],
])("reads the filename from %s", (header, expected) => {
  expect(attachmentFilename(header)).toBe(expected);
});

test("saves the workbook under the API's filename", async () => {
  const fetch = vi.fn().mockResolvedValue(
    new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-disposition": `attachment; filename="Fall.xlsx"` },
    }),
  );
  vi.stubGlobal("fetch", fetch);

  await downloadTournamentResults(7);

  expect(fetch).toHaveBeenCalledWith(
    "/api/tournaments/7/results/export",
    expect.objectContaining({ credentials: "same-origin", cache: "no-store" }),
  );
  expect(click).toHaveBeenCalledWith("Fall.xlsx", "blob:results");
  expect(document.querySelector("a[download]")).toBeNull();
  vi.runAllTimers();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:results");
});

test("falls back to a generic filename", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(new Uint8Array([1]))),
  );
  await downloadTournamentResults(7);
  expect(click).toHaveBeenCalledWith(
    "tournament-7-results.xlsx",
    "blob:results",
  );
});

test("reports an API error instead of saving it as a file", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ code: "TOURNAMENT_NOT_CLOSED" }, { status: 409 }),
      ),
  );
  await expect(downloadTournamentResults(7)).rejects.toMatchObject({
    code: "TOURNAMENT_NOT_CLOSED",
  });
  expect(click).not.toHaveBeenCalled();
});

test("treats an ended session as signed out", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
  );
  await expect(downloadTournamentResults(7)).rejects.toMatchObject({
    code: "UNAUTHENTICATED",
  });
});

test("reports a network failure as a connection error", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  await expect(downloadTournamentResults(7)).rejects.toMatchObject({
    code: "CONNECTION_ERROR",
  });
});
