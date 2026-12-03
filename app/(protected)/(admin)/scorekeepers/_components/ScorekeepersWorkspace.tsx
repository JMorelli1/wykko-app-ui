"use client";

import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
    createScorekeeperClient,
    scorekeeperKeys,
} from "@/lib/scorekeepers/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ScorekeeperRoster } from "./ScorekeeperRoster";

export function ScorekeepersWorkspace() {
  const [api] = useState(createScorekeeperClient);
  const roster = useQuery({
    queryKey: scorekeeperKeys.list,
    queryFn: () =>
      api.list().catch((error: unknown) => {
        redirectIfSignedOut(error);
        throw error;
      }),
  });

  if (roster.data) {
    return (
      <ScorekeeperRoster
        api={api}
        accounts={roster.data}
        refreshError={
          roster.isError && (
            <Alert
              title="Could not refresh scorekeepers."
              action={
                <Button variant="link" onClick={() => void roster.refetch()}>
                  Try again
                </Button>
              }
            />
          )
        }
      />
    );
  }

  return (
    <>
      <PageContentHeader title="Scorekeepers" />
      {roster.isError && !roster.isFetching ? (
        <Alert
          title="Could not load scorekeepers."
          message={roster.error.message}
          action={
            <Button variant="outline" onClick={() => void roster.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <Alert tone="loading" message="Loading scorekeepers…" />
      )}
    </>
  );
}
