"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/Session";
import { competitorApi, CompetitorApiError } from "@/lib/competitors/client";
import type { Competitor, CompetitorInput } from "@/lib/competitors/types";
import CompetitorForm from "./CompetitorForm";
import DeleteCompetitorDialog from "./DeleteCompetitorDialog";
import styles from "./Competitors.module.css";

type Props = { tournamentId: string };
type RosterStatus = "loading" | "ready" | "not-found" | "error";

export default function CompetitorRoster({ tournamentId }: Props) {
  const { account, status: sessionStatus } = useSession();
  const [entries, setEntries] = useState<Competitor[]>([]);
  const [status, setStatus] = useState<RosterStatus>("loading");
  const [message, setMessage] = useState<string>();
  const [messageError, setMessageError] = useState(false);
  const [editor, setEditor] = useState<"new" | "edit" | null>(null);
  const [selected, setSelected] = useState<Competitor | null>(null);
  const [opening, setOpening] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Competitor | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    setMessage(undefined);
    setMessageError(false);
    try {
      setEntries(await competitorApi.list(tournamentId));
      setStatus("ready");
    } catch (error) {
      setStatus(error instanceof CompetitorApiError && error.status === 404 ? "not-found" : "error");
      setMessage(error instanceof Error ? error.message : "Unable to load registrations.");
      setMessageError(true);
    }
  }, [tournamentId]);

  useEffect(() => {
    if (sessionStatus !== "ready" || account.accountRole !== "admin") return;
    let active = true;
    competitorApi.list(tournamentId).then(
      (result) => { if (active) { setEntries(result); setStatus("ready"); setMessage(undefined); setMessageError(false); } },
      (error: unknown) => { if (active) {
        setStatus(error instanceof CompetitorApiError && error.status === 404 ? "not-found" : "error");
        setMessage(error instanceof Error ? error.message : "Unable to load registrations.");
        setMessageError(true);
      } },
    );
    return () => { active = false; };
  }, [tournamentId, account.accountRole, sessionStatus]);

  if (sessionStatus !== "ready" || account.accountRole !== "admin") {
    return <p role="alert">Administrator access is required to manage competitors.</p>;
  }

  async function edit(entry: Competitor) {
    if (opening) return;
    setOpening(true);
    setMessage(undefined);
    setMessageError(false);
    try {
      const saved = await competitorApi.get(tournamentId, entry.registrationId);
      setSelected(saved);
      setEditor("edit");
    } catch (error) {
      setMessageError(true);
      setMessage(error instanceof CompetitorApiError && error.status === 404
        ? "That registration was not found. Refresh the roster."
        : error instanceof Error ? error.message : "Unable to open this registration.");
    } finally { setOpening(false); }
  }

  async function save(input: CompetitorInput) {
    const result = editor === "edit" && selected
      ? await competitorApi.update(tournamentId, selected.registrationId, input)
      : await competitorApi.create(tournamentId, input);
    // Use the API-returned fields, not the unsaved form values.
    setEntries((previous) => editor === "edit" && selected
      ? previous.map((entry) => String(entry.registrationId) === String(selected.registrationId) ? result : entry)
      : [...previous, result]);
    setEditor(null);
    setSelected(null);
    setMessage("Registration saved successfully.");
    setMessageError(false);
  }

  async function remove() {
    if (!deleteTarget) return;
    await competitorApi.remove(tournamentId, deleteTarget.registrationId);
    setEntries((previous) => previous.filter((entry) => String(entry.registrationId) !== String(deleteTarget.registrationId)));
    setDeleteTarget(null);
    setMessage("Registration deleted.");
    setMessageError(false);
  }

  return (
    <div className={styles.wrapper}>
      <header className={styles.header}>
        <div><h1>Competitor registration</h1><p className={styles.muted}>Tournament {tournamentId}</p></div>
        {!editor && status === "ready" && (
          <Button onClick={() => { setSelected(null); setEditor("new"); setDeleteTarget(null); }}>
            Register competitor / walk-in
          </Button>
        )}
      </header>
      {message && <Alert title={messageError ? "Registration error" : "Registration notice"} message={message} tone={messageError ? "error" : "success"} />}
      {status === "loading" && <p role="status">Loading registered competitors…</p>}
      {status === "not-found" && <p role="alert">Tournament not found.</p>}
      {status === "error" && <Button onClick={() => void load()}>Try again</Button>}
      {status === "ready" && editor && (
        <CompetitorForm
          key={editor === "edit" ? String(selected?.registrationId) : "new"}
          initial={editor === "edit" && selected ? selected : undefined}
          onSave={save}
          onCancel={() => { setEditor(null); setSelected(null); }}
        />
      )}
      {status === "ready" && !editor && (
        <section aria-label="Tournament roster">
          <div className={styles.toolbar}>
            <h2>Registered competitors ({entries.length})</h2>
            <Button variant="outline" onClick={() => void load()}>Refresh roster</Button>
          </div>
          {entries.length === 0
            ? <p role="status">No competitors have been registered for this tournament.</p>
            : <div className={styles.tableScroll}><table className={styles.table}>
                <thead><tr><th scope="col">First name</th><th scope="col">Last name</th><th scope="col">Email</th><th scope="col">Actions</th></tr></thead>
                <tbody>{entries.map((entry) => (
                  <tr key={String(entry.registrationId)}>
                    <td>{entry.firstName}</td><td>{entry.lastName}</td><td>{entry.email}</td>
                    <td><div className={styles.actions}>
                      <Button variant="outline" disabled={opening} onClick={() => void edit(entry)}>Edit {entry.firstName} {entry.lastName}</Button>
                      <Button variant="destructive" disabled={opening} onClick={() => setDeleteTarget(entry)}>Delete {entry.firstName} {entry.lastName}</Button>
                    </div></td>
                  </tr>
                ))}</tbody>
              </table></div>}
          {deleteTarget && <DeleteCompetitorDialog
            key={String(deleteTarget.registrationId)}
            competitor={deleteTarget}
            onCancel={() => setDeleteTarget(null)}
            onConfirm={remove}
          />}
        </section>
      )}
    </div>
  );
}
