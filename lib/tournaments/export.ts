import { ApiError, apiErrorFromResponse } from "@/lib/api/errors";

/** Read the filename from a Content-Disposition header, preferring the UTF-8 form. */
export function attachmentFilename(header: string | null): string | undefined {
  if (!header) return undefined;
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded.trim());
    } catch {
      // Fall through to the plain filename.
    }
  }
  const plain = /filename\s*=\s*("([^"]*)"|[^;]+)/i.exec(header);
  return (plain?.[2] ?? plain?.[1])?.trim() || undefined;
}

/** Download a closed tournament's results workbook and save it in the browser. */
export async function downloadTournamentResults(id: number): Promise<void> {
  let response: Response;
  let blob: Blob;
  try {
    response = await fetch(
      `/api/tournaments/${encodeURIComponent(String(id))}/results/export`,
      {
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      },
    );
    blob = await response.blob();
  } catch {
    throw new ApiError("CONNECTION_ERROR");
  }

  if (!response.ok) {
    let body: unknown;
    try {
      body = JSON.parse(await blob.text());
    } catch {
      body = undefined;
    }
    throw apiErrorFromResponse(response.status, body, false);
  }

  const filename =
    attachmentFilename(response.headers.get("content-disposition")) ??
    `tournament-${id}-results.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Give the browser a moment to start the download before releasing the blob.
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
}
