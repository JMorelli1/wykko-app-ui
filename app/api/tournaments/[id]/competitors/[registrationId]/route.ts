import { proxyCompetitorApi } from "@/lib/server/competitor-proxy";
type Context = { params: Promise<{ id: string; registrationId: string }> };
export async function GET(request: Request, { params }: Context) {
  const { id, registrationId } = await params;
  return proxyCompetitorApi(request, [id, registrationId]);
}
export async function PATCH(request: Request, { params }: Context) {
  const { id, registrationId } = await params;
  return proxyCompetitorApi(request, [id, registrationId]);
}
export async function DELETE(request: Request, { params }: Context) {
  const { id, registrationId } = await params;
  return proxyCompetitorApi(request, [id, registrationId]);
}
