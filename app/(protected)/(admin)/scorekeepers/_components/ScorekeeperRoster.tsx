"use client";

import { CommonList, CommonListItem } from "@/components/CommonList";
import { PageContentHeader } from "@/components/PageContentHeader";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  scorekeeperKeys,
  scorekeeperName,
  type createScorekeeperClient,
  type Scorekeeper,
} from "@/lib/scorekeepers/client";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ScorekeeperDialogs } from "./ScorekeeperDialogs";
import styles from "./ScorekeeperRoster.module.css";

export function ScorekeeperRoster({
  api,
  accounts,
  refreshError,
}: {
  api: ReturnType<typeof createScorekeeperClient>;
  accounts: Scorekeeper[];
  refreshError: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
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
    .sort(
      (left, right) =>
        scorekeeperName(left).localeCompare(scorekeeperName(right)) ||
        left.id - right.id,
    );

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
            <CommonList
              totalTitle="Total scorekeepers"
              aria-label="Scorekeeper roster"
            >
              {visibleAccounts.map((account) => (
                <CommonListItem
                  key={account.id}
                  title={scorekeeperName(account) || "Unnamed scorekeeper"}
                  subtitle={account.email}
                  onEdit={(event) => open(account.id, event.currentTarget)}
                />
              ))}
            </CommonList>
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
