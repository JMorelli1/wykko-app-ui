"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "@/components/Session";
import { competitorApi, CompetitorApiError } from "@/lib/competitors/client";
import {
  validateCompetitor,
  type Competitor,
  type CompetitorInput,
  type FieldErrors,
  type Tournament,
} from "@/lib/competitors/types";
import styles from "./CompetitorWorkspace.module.css";

type Modal = "register" | "edit" | "details" | "delete" | null;
function message(error: unknown) {
  return error instanceof Error ? error.message : "Please try again.";
}
function Dialog({
  title,
  children,
  onClose,
  disabled = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  disabled?: boolean;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !disabled) onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [disabled, onClose]);
  return (
    <div className={styles.backdrop}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={styles.modal}
      >
        <div className={styles.dialogTitle}>
          <h2>{title}</h2>
          <button
            type="button"
            disabled={disabled}
            onClick={onClose}
            aria-label="Close dialog"
            className={styles.close}
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function RegistrationForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Competitor;
  onSave: (input: CompetitorInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<CompetitorInput>({
    firstName: initial?.firstName ?? "",
    lastName: initial?.lastName ?? "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const issues = validateCompetitor(form);
    setErrors(issues);
    setError("");
    if (Object.keys(issues).length > 0) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await onSave({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
      });
    } catch (ex) {
      if (ex instanceof CompetitorApiError)
        setErrors({
          firstName: ex.fieldErrors.firstName,
          lastName: ex.fieldErrors.lastName,
        });
      setError(message(ex));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-busy={saving}>
      <p className={styles.muted}>
        {initial
          ? "Correct this competitor's saved registration."
          : "Register a tournament competitor or walk-in."}
      </p>
      <div className={styles.highlight}>
        <strong>
          {initial
            ? `${initial.firstName} ${initial.lastName}`
            : "New tournament competitor"}
        </strong>
        <small>Registration details</small>
      </div>
      {(
        [
          ["firstName", "First name"],
          ["lastName", "Last name"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className={styles.field}>
          <span>{label} *</span>
          <input
            name={key}
            type="text"
            value={form[key]}
            disabled={saving}
            autoComplete={key === "firstName" ? "given-name" : "family-name"}
            aria-invalid={Boolean(errors[key])}
            aria-describedby={errors[key] ? `field-${key}-error` : undefined}
            onChange={(e) => {
              setForm((old) => ({ ...old, [key]: e.target.value }));
              setErrors((old) => ({ ...old, [key]: undefined }));
            }}
          />
          {errors[key] && (
            <small
              role="alert"
              id={`field-${key}-error`}
              className={styles.errorText}
            >
              {errors[key]}
            </small>
          )}
        </label>
      ))}
      <p className={styles.muted}>
        Only first and last name are required. Event assignments are managed
        separately.
      </p>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className={styles.primary} disabled={saving}>
          {saving
            ? "Saving…"
            : initial
              ? "Save competitor"
              : "Register competitor"}
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function CompetitorWorkspace({
  initialTournamentId,
}: {
  initialTournamentId?: number;
}) {
  const { account, status } = useSession();
  const admin = status === "ready" && account.accountRole === "admin";
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(
    initialTournamentId &&
      Number.isSafeInteger(initialTournamentId) &&
      initialTournamentId > 0
      ? initialTournamentId
      : null,
  );
  const [tournamentState, setTournamentState] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [rosterState, setRosterState] = useState<
    "loading" | "ready" | "error" | "not-found"
  >("loading");
  const [roster, setRoster] = useState<Competitor[]>([]);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [target, setTarget] = useState<Competitor | null>(null);
  const [opening, setOpening] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteBusy = useRef(false);
  const currentTournament = useRef(selectedId);
  useEffect(() => {
    currentTournament.current = selectedId;
  }, [selectedId]);
  const close = useCallback(() => {
    setModal(null);
    setTarget(null);
    setError("");
    setDeleteError("");
  }, []);

  const getTournaments = useCallback(
    () =>
      competitorApi.tournaments().then(
        (found) => {
          setTournaments(found);
          setSelectedId((id) => id ?? found[0]?.id ?? null);
          setTournamentState("ready");
        },
        (e: unknown) => {
          setError(message(e));
          setTournamentState("error");
        },
      ),
    [],
  );
  useEffect(() => {
    if (admin) void getTournaments();
  }, [admin, getTournaments]);
  const refresh = useCallback(async (id: number) => {
    setRosterState("loading");
    setError("");
    try {
      const result = await competitorApi.list(id);
      if (currentTournament.current === id) {
        setRoster(result);
        setRosterState("ready");
      }
    } catch (e) {
      if (currentTournament.current === id) {
        setRosterState(
          e instanceof CompetitorApiError && e.status === 404
            ? "not-found"
            : "error",
        );
        setError(message(e));
      }
    }
  }, []);
  useEffect(() => {
    if (!admin || tournamentState !== "ready" || selectedId === null) return;
    let active = true;
    competitorApi.list(selectedId).then(
      (found) => {
        if (active) {
          setRoster(found);
          setRosterState("ready");
        }
      },
      (e: unknown) => {
        if (active) {
          setError(message(e));
          setRosterState(
            e instanceof CompetitorApiError && e.status === 404
              ? "not-found"
              : "error",
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [admin, selectedId, tournamentState]);
  const tournament = tournaments.find((item) => item.id === selectedId);
  const filtered = roster.filter((item) =>
    `${item.firstName} ${item.lastName}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  async function open(entry: Competitor, mode: "edit" | "details") {
    if (opening || selectedId === null) return;
    setOpening(true);
    setError("");
    setNotice("");
    try {
      setTarget(await competitorApi.get(selectedId, entry.registrationId));
      setModal(mode);
    } catch (e) {
      setError(message(e));
    } finally {
      setOpening(false);
    }
  }
  async function save(input: CompetitorInput) {
    if (selectedId === null) return;
    const updated =
      modal === "edit" && target
        ? await competitorApi.update(selectedId, target.registrationId, input)
        : await competitorApi.create(selectedId, input);
    setRoster((items) =>
      modal === "edit" && target
        ? items.map((item) =>
            item.registrationId === target.registrationId ? updated : item,
          )
        : [...items, updated],
    );
    close();
    setNotice(
      modal === "edit"
        ? "Competitor updated successfully."
        : "Competitor registered successfully.",
    );
  }
  async function remove() {
    if (deleteBusy.current || !target || selectedId === null) return;
    deleteBusy.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await competitorApi.remove(selectedId, target.registrationId);
      setRoster((items) =>
        items.filter((item) => item.registrationId !== target.registrationId),
      );
      close();
      setNotice("Competitor registration deleted.");
    } catch (e) {
      setDeleteError(message(e));
    } finally {
      deleteBusy.current = false;
      setDeleting(false);
    }
  }
  if (!admin)
    return (
      <p role="alert">
        Only signed-in administrators can manage competitor registrations.
      </p>
    );
  return (
    <div className={styles.workspace}>
      <div className={styles.brand}>
        <Image
          src="/images/auth/ring-ready.svg"
          alt="RingReady"
          width={125}
          height={55}
          priority
        />
        <small>Tournament administration</small>
      </div>
      <nav className={styles.tabs} aria-label="Tournament navigation">
        <Link href="/overview">Overview</Link>
        <Link href="/scorekeepers">Scorekeepers</Link>
        <Link href="/competitors" aria-current="page">
          Competitors
        </Link>
        <Link href="/events">Events</Link>
        <Link href="/rings">Rings</Link>
      </nav>
      <div className={styles.main}>
        <span className={styles.eyebrow}>TOURNAMENT SETUP</span>
        <div className={styles.heading}>
          <div>
            <h1>Competitors</h1>
            <p>Manage registrations for a selected tournament.</p>
          </div>
          <button
            type="button"
            className={styles.smallButton}
            disabled={!selectedId || rosterState === "loading"}
            onClick={() => selectedId && void refresh(selectedId)}
          >
            Refresh roster
          </button>
        </div>
        {tournamentState === "loading" && (
          <p role="status">Loading tournaments…</p>
        )}
        {tournamentState === "error" && (
          <div role="alert" className={styles.error}>
            {error}
            <button
              className={styles.secondary}
              onClick={() => {
                setTournamentState("loading");
                setError("");
                void getTournaments();
              }}
            >
              Retry
            </button>
          </div>
        )}
        {tournamentState === "ready" && tournaments.length === 0 && (
          <p className={styles.empty}>
            No tournaments yet. Create a tournament before registering
            competitors.
          </p>
        )}
        {tournamentState === "ready" && tournaments.length > 0 && (
          <>
            <label className={styles.tournamentChoice}>
              Selected tournament
              <select
                value={selectedId ?? ""}
                onChange={(e) => {
                  currentTournament.current = Number(e.target.value);
                  setSelectedId(Number(e.target.value));
                  setRosterState("loading");
                  setNotice("");
                  setSearch("");
                  close();
                }}
              >
                {!tournament && (
                  <option value={selectedId ?? ""}>
                    Tournament {selectedId} (not found)
                  </option>
                )}
                {tournaments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            {rosterState === "loading" && (
              <p role="status" className={styles.empty}>
                Loading registered competitors…
              </p>
            )}
            {(rosterState === "error" || rosterState === "not-found") && (
              <div role="alert" className={styles.error}>
                {rosterState === "not-found" ? "Tournament not found." : error}
                <button
                  className={styles.secondary}
                  onClick={() => selectedId && void refresh(selectedId)}
                >
                  Try again
                </button>
              </div>
            )}
            {rosterState === "ready" && (
              <>
                <button
                  className={styles.primary}
                  onClick={() => {
                    setModal("register");
                    setTarget(null);
                    setNotice("");
                    setError("");
                  }}
                >
                  Register competitor / walk-in
                </button>
                <label className={styles.search}>
                  <span className={styles.srOnly}>Search competitors</span>
                  <input
                    placeholder="Search competitors"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <p className={styles.count}>
                  Total competitors: <b>{roster.length}</b>
                </p>
                {notice && (
                  <p role="status" className={styles.success}>
                    {notice}
                  </p>
                )}
                {error && (
                  <p role="alert" className={styles.error}>
                    {error}
                  </p>
                )}
                {roster.length === 0 && (
                  <p className={styles.empty}>
                    No competitors registered yet. Add the first competitor
                    above.
                  </p>
                )}
                {roster.length > 0 && filtered.length === 0 && (
                  <p className={styles.empty}>
                    No competitors match your search.
                  </p>
                )}
                <ul className={styles.roster} aria-label="Tournament roster">
                  {filtered.map((entry) => (
                    <li className={styles.entry} key={entry.registrationId}>
                      <span className={styles.avatar} aria-hidden="true">
                        {(entry.firstName[0] ?? "") + (entry.lastName[0] ?? "")}
                      </span>
                      <div className={styles.person}>
                        <strong>
                          {entry.firstName} {entry.lastName}
                        </strong>
                      </div>
                      <div className={styles.entryButtons}>
                        <span className={styles.registered}>Registered</span>
                        <button
                          disabled={opening}
                          onClick={() => void open(entry, "details")}
                          aria-label={`View ${entry.firstName} ${entry.lastName}`}
                        >
                          View
                        </button>
                        <button
                          disabled={opening}
                          onClick={() => void open(entry, "edit")}
                          aria-label={`Edit ${entry.firstName} ${entry.lastName}`}
                        >
                          Edit
                        </button>
                        <button
                          disabled={opening}
                          className={styles.redOutline}
                          onClick={() => {
                            setDeleteError("");
                            setTarget(entry);
                            setModal("delete");
                          }}
                          aria-label={`Delete ${entry.firstName} ${entry.lastName}`}
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </div>
      {modal === "register" && (
        <Dialog title="Register competitor" onClose={close}>
          <RegistrationForm onSave={save} onCancel={close} />
        </Dialog>
      )}
      {modal === "edit" && target && (
        <Dialog title="Edit competitor" onClose={close}>
          <RegistrationForm
            key={target.registrationId}
            initial={target}
            onSave={save}
            onCancel={close}
          />
        </Dialog>
      )}
      {modal === "details" && target && (
        <Dialog title="Competitor details" onClose={close}>
          <p className={styles.muted}>Tournament registration</p>
          <div className={styles.highlight}>
            <strong>
              {target.firstName} {target.lastName}
            </strong>
            <small>
              Registered · {tournament?.name ?? `Tournament ${selectedId}`}
            </small>
          </div>
          <p className={styles.muted}>
            Registration is saved under this tournament. No email address is
            required.
          </p>
          <p className={styles.muted}>
            Event assignment and ring placement are handled separately.
          </p>
          <div className={styles.actions}>
            <button className={styles.primary} onClick={() => setModal("edit")}>
              Edit registration
            </button>
            <button className={styles.secondary} onClick={close}>
              Close
            </button>
          </div>
        </Dialog>
      )}
      {modal === "delete" && target && (
        <Dialog
          title="Delete competitor registration?"
          onClose={close}
          disabled={deleting}
        >
          <p className={styles.muted}>
            Confirm the selected tournament registration.
          </p>
          <div className={styles.highlight}>
            <strong>
              {target.firstName} {target.lastName}
            </strong>
            <small>
              Registered · {tournament?.name ?? `Tournament ${selectedId}`}
            </small>
          </div>
          <p className={styles.warning}>
            Deletion removes associated event entries and match participation.
            It must be blocked if any associated event has scores or posted
            results.
          </p>
          <p className={styles.muted}>
            Event and scoring data are not yet present in the supplied backend;
            the deletion safeguard must be connected when that module is
            integrated.
          </p>
          {deleteError && (
            <p role="alert" className={styles.error}>
              {deleteError}
            </p>
          )}
          <div className={styles.actions}>
            <button
              className={styles.danger}
              disabled={deleting}
              onClick={() => void remove()}
            >
              {deleting ? "Deleting…" : "Confirm deletion"}
            </button>
            <button
              className={styles.secondary}
              disabled={deleting}
              onClick={close}
            >
              Cancel
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
