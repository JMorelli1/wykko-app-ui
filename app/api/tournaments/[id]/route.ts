import { proxyTournaments } from "@/lib/server/api-proxy";

/** Ids are numbers. Anything else is rejected here so it can never alter the path sent to the API. */
const TOURNAMENT_ID = /^\d{1,18}$/;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!TOURNAMENT_ID.test(id)) {
    return Response.json(
      {
        code: "INVALID_ID",
        message: "The tournament identifier is not valid.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  return proxyTournaments(request, `/tournaments/${id}`);
}
