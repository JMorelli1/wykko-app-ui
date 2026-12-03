"use client";

import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createScorekeeperClient,
  scorekeeperKeys,
  scorekeeperName,
  type Scorekeeper,
} from "@/lib/scorekeepers/client";
import { redirectIfSignedOut } from "@/lib/tournaments/errors";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { ScorekeeperDialogs } from "./ScorekeeperDialogs";
import styles from "./page.module.css";

export default function ScorekeepersPage() {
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

type SortColumn = "name" | "email";

function ScorekeeperRoster({
  api,
  accounts,
  refreshError,
}: {
  api: ReturnType<typeof createScorekeeperClient>;
  accounts: Scorekeeper[];
  refreshError: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ column: SortColumn; descending: boolean }>(
    {
      column: "name",
      descending: false,
    },
  );
  const [selection, setSelection] = useState<"create" | number>();
  const [notice, setNotice] = useState("");
  const addButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const term = search.trim().toLowerCase();
  const visibleAccounts = accounts
    .filter((account) =>
      [scorekeeperName(account), account.email].some((value) =>
        value.toLowerCase().includes(term),
      ),
    )
    .sort((left, right) => {
      const value = (account: Scorekeeper) =>
        sort.column === "name" ? scorekeeperName(account) : account.email;
      const order =
        value(left).localeCompare(value(right)) || left.id - right.id;
      return sort.descending ? -order : order;
    });

  function open(next: "create" | number, button: HTMLButtonElement) {
    trigger.current = button;
    setNotice("");
    setSelection(next);
  }

  const finalFocus = useCallback(
    () =>
      (trigger.current?.isConnected ? trigger.current : addButton.current) ??
      false,
    [],
  );

  async function saved(account: Scorekeeper, created: boolean) {
    await queryClient.cancelQueries({ queryKey: scorekeeperKeys.list });
    queryClient.setQueryData(scorekeeperKeys.detail(account.id), account);
    queryClient.setQueryData<Scorekeeper[]>(
      scorekeeperKeys.list,
      (current = []) => [
        ...current.filter(({ id }) => id !== account.id),
        account,
      ],
    );
    void queryClient.invalidateQueries({
      queryKey: scorekeeperKeys.list,
      exact: true,
    });
    setSelection(undefined);
    setNotice(created ? "Scorekeeper created." : "Scorekeeper updated.");
  }

  async function deleted(id: number) {
    await queryClient.cancelQueries({ queryKey: scorekeeperKeys.list });
    queryClient.removeQueries({ queryKey: scorekeeperKeys.detail(id) });
    queryClient.setQueryData<Scorekeeper[]>(
      scorekeeperKeys.list,
      (current = []) => current.filter((account) => account.id !== id),
    );
    void queryClient.invalidateQueries({
      queryKey: scorekeeperKeys.list,
      exact: true,
    });
    trigger.current = null;
    setSelection(undefined);
    setNotice("Scorekeeper deleted.");
  }

  return (
    <>
      <PageContentHeader
        title="Scorekeepers"
        eyebrow="Tournament Setup"
        description="Manage scorekeeper accounts and passwords."
        actionBar={
          <>
            <Button
              ref={addButton}
              onClick={(event) => open("create", event.currentTarget)}
            >
              Add Scorekeeper
            </Button>
            <Input
              role="searchbox"
              className={styles.searchBar}
              aria-label="Search scorekeepers"
              placeholder="Search scorekeepers"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </>
        }
      />
      {refreshError}
      <Alert tone="success" message={notice} />
      {accounts.length === 0 ? (
        !refreshError && <Alert tone="empty" message="No scorekeepers yet." />
      ) : (
        <>
          {visibleAccounts.length === 0 ? (
            <Alert tone="empty" message="No scorekeepers match your search." />
          ) : (
            <table className={styles.roster} aria-label="Scorekeeper roster">
              <thead>
                <tr>
                  {(["name", "email"] as const).map((column) => (
                    <th
                      key={column}
                      scope="col"
                      aria-sort={
                        sort.column === column
                          ? sort.descending
                            ? "descending"
                            : "ascending"
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSort({
                            column,
                            descending:
                              sort.column === column && !sort.descending,
                          })
                        }
                      >
                        {column === "name" ? "Name" : "Email"}
                        {sort.column === column && (
                          <span aria-hidden="true">
                            {" "}
                            {sort.descending ? "↓" : "↑"}
                          </span>
                        )}
                      </button>
                    </th>
                  ))}
                  <th scope="col" className={styles.actions}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleAccounts.map((account) => (
                  <tr key={account.id}>
                    <td>{scorekeeperName(account) || "Unnamed scorekeeper"}</td>
                    <td>{account.email}</td>
                    <td>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit scorekeeper: ${scorekeeperName(account) || account.email}`}
                        onClick={(event) =>
                          open(account.id, event.currentTarget)
                        }
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {selection !== undefined && (
        <ScorekeeperDialogs
          api={api}
          selection={selection}
          onClose={() => setSelection(undefined)}
          finalFocus={finalFocus}
          onSaved={saved}
          onDeleted={deleted}
        />
      )}
    </>
  );
}
