import { expect, test } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { queryRetry } from "@/lib/query/client";

test.each([400, 401, 403, 404, 409, 422])(
  "does not retry HTTP %s",
  (status) => {
    expect(
      queryRetry(0, new ApiError("REQUEST_FAILED", status, "Rejected")),
    ).toBe(false);
  },
);
test("retries transient reads once", () => {
  const error = new ApiError("NETWORK_ERROR", 0, "Offline");
  expect(queryRetry(0, error)).toBe(true);
  expect(queryRetry(1, error)).toBe(false);
});
