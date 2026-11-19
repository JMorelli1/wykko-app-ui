import { QueryClient } from "@tanstack/react-query";

export function queryRetry(failureCount: number, error: Error) {
  const status = "status" in error ? Number(error.status) : 0;
  const code = "code" in error ? String(error.code) : "";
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
