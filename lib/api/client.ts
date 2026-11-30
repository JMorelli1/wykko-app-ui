import { z } from "zod";
import { ApiError, apiErrorFromResponse } from "./errors";

const csrfTokenSchema = z.object({
  token: z.string().min(1),
  headerName: z.literal("X-CSRF-TOKEN"),
});

type ApiPath = `/api/${string}`;
type RequestOptions =
  | { method?: "GET" }
  | { method: "POST" | "PATCH" | "PUT"; json: object }
  | { method: "POST"; form: URLSearchParams }
  | { method: "POST" | "DELETE" };

async function send<Schema extends z.ZodType>(
  path: ApiPath,
  schema: Schema,
  options: RequestOptions,
  token?: z.infer<typeof csrfTokenSchema>,
): Promise<z.output<Schema>> {
  const headers: Record<string, string> = {};
  if (token) headers[token.headerName] = token.token;

  let body: string | URLSearchParams | undefined;
  if ("json" in options) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  } else if ("form" in options) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = options.form;
  }

  let response: Response;
  let text: string;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body,
      credentials: "same-origin",
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      redirect: "error",
    });
    text = await response.text();
  } catch {
    throw new ApiError("CONNECTION_ERROR");
  }

  let value: unknown;
  try {
    value = text === "" ? undefined : JSON.parse(text);
  } catch {
    if (response.ok) throw new ApiError("INVALID_RESPONSE", response.status);
  }

  if (!response.ok) {
    throw apiErrorFromResponse(
      response.status,
      value,
      path === "/api/auth/login",
    );
  }

  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new ApiError("INVALID_RESPONSE", response.status);
  return parsed.data;
}

/** Create a same-origin API client with a per-instance CSRF token. */
export function createApiClient() {
  let csrf: Promise<z.infer<typeof csrfTokenSchema>> | undefined;

  function resetCsrf() {
    csrf = undefined;
  }

  function getCsrf() {
    if (csrf) return csrf;
    const pending = send("/api/auth/csrf", csrfTokenSchema, {}).catch(
      (error) => {
        if (csrf === pending) resetCsrf();
        throw error;
      },
    );
    csrf = pending;
    return pending;
  }

  async function request<Schema extends z.ZodType>(
    path: ApiPath,
    schema: Schema,
    options: RequestOptions = {},
  ): Promise<z.output<Schema>> {
    const tokenRequest =
      options.method && options.method !== "GET" ? getCsrf() : undefined;
    const cached = csrf;
    const token = await tokenRequest;
    try {
      return await send(path, schema, options, token);
    } catch (error) {
      if (error instanceof ApiError && csrf === cached) {
        if (error.code === "UNAUTHENTICATED") resetCsrf();
        if (token && error.code === "INVALID_CSRF") {
          resetCsrf();
          // Prepare the next attempt without resending this mutation.
          try {
            await getCsrf();
          } catch {
            throw new ApiError("CSRF_REFRESH_FAILED");
          }
        }
      }
      throw error;
    }
  }

  return {
    request,
    empty: (path: ApiPath, options: RequestOptions) =>
      request(path, z.undefined(), options),
    async refreshCsrf() {
      resetCsrf();
      return getCsrf();
    },
    resetCsrf,
  };
}
