import { z } from "zod";

const fieldIssueSchema = z.object({
  field: z.string(),
  message: z.string(),
});

export type FieldIssue = z.infer<typeof fieldIssueSchema>;

const errorResponseSchema = z.object({
  code: z.string().min(1).optional().catch(undefined),
  message: z.string().min(1).optional().catch(undefined),
  fields: z
    .array(fieldIssueSchema.nullable().catch(null))
    .optional()
    .catch(undefined),
});

const messages = new Map([
  [
    "CONNECTION_ERROR",
    "Unable to reach the service. Check your connection and try again.",
  ],
  ["INVALID_RESPONSE", "The server returned details we couldn’t read."],
  ["CSRF_REFRESH_FAILED", "Unable to prepare your request."],
]);

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 0,
    public readonly serverMessage?: string,
    public readonly fields: FieldIssue[] = [],
  ) {
    const fallback = status
      ? `Request failed (${status}).`
      : "Please try again.";
    super(serverMessage ?? messages.get(code) ?? fallback);
    this.name = "ApiError";
  }
}

export function apiErrorFromResponse(
  status: number,
  body: unknown,
  isLogin: boolean,
) {
  const { data } = errorResponseSchema.safeParse(body);
  const code =
    status === 401 && !(isLogin && data?.code === "INVALID_CREDENTIALS")
      ? "UNAUTHENTICATED"
      : (data?.code ?? "REQUEST_FAILED");

  return new ApiError(
    code,
    status,
    data?.message,
    data?.fields?.filter((issue) => issue !== null),
  );
}
