import { queryOptions } from "@tanstack/react-query";
import { createUserClient } from "./client";

export const scorekeepersOptions = () =>
  queryOptions({
    queryKey: ["users", "scorekeepers"],
    queryFn: () => createUserClient().scorekeepers(),
  });
