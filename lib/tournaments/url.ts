export type TournamentIdentity =
  | { status: "missing" }
  | { status: "invalid" }
  | { status: "valid"; id: number };

export function parseTournamentId(
  params: Pick<URLSearchParams, "getAll">,
): TournamentIdentity {
  const values = params.getAll("tournamentId");
  if (values.length === 0) return { status: "missing" };
  if (values.length !== 1 || !/^[1-9]\d*$/.test(values[0]))
    return { status: "invalid" };
  const id = Number(values[0]);
  return Number.isSafeInteger(id)
    ? { status: "valid", id }
    : { status: "invalid" };
}

/** Retain existing query parameters while carrying the workspace identity forward. */
export function tournamentHref(
  path: string,
  params: { toString(): string },
  id: number,
) {
  const url = new URL(path, "http://workspace.local");
  const merged = new URLSearchParams(params.toString());
  url.searchParams.forEach((value, key) => merged.set(key, value));
  merged.set("tournamentId", String(id));
  return `${url.pathname}?${merged.toString()}${url.hash}`;
}
