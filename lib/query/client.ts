import { ApiError } from "@/lib/api/errors";
import { QueryClient } from "@tanstack/react-query";

export function queryRetry(failureCount: number, error: Error) {
  const { status, code } =
    error instanceof ApiError ? error : { status: 0, code: "" };
  if (
    (status >= 400 && status < 500) ||
    /INVALID|FORBIDDEN|UNAUTHENTICATED|NOT_FOUND|CSRF/.test(code)
  )
    return false;
  return failureCount < 1;
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: queryRetry },
      mutations: { retry: false },
    },
  });
}
