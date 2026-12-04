"use client";

import { ManageTournamentsDialog } from "@/components/ManageTournamentsDialog";
import { useSession } from "@/components/Session";
import { SwitchTournamentDialog } from "@/components/SwitchTournamentDialog";
import { assignedTournamentsOptions } from "@/lib/tournaments/assigned";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronsUpDown,
  LogOut,
  Trophy,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./AccountMenu.module.css";

export function AccountMenu() {
  const { account, busy, logout } = useSession();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [switching, setSwitching] = useState(false);
  const scorekeeper = account.accountRole === "scorekeeper";
  // Switching only helps a scorekeeper assigned to more than one tournament.
  const assignments = useQuery({
    ...assignedTournamentsOptions(account.id),
    enabled: scorekeeper,
  });
  const canSwitch = scorekeeper && (assignments.data?.length ?? 0) > 1;
  const trigger = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const id = useId();
  const names = [account.firstName?.trim(), account.lastName?.trim()].filter(
    (name): name is string => Boolean(name),
  );
  const name = names.join(" ") || account.email;
  const shortName = names[0] ?? account.email;
  const initials = names.length
    ? names.map((part) => part[0]).join("")
    : account.email.slice(0, 2);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  return (
    <>
      <div
        className={styles.account}
        ref={wrapper}
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
            setOpen(false);
        }}
        onKeyDown={(e) => {
          if (open && e.key === "Escape") {
            e.preventDefault();
            setOpen(false);
            trigger.current?.focus();
          }
        }}
      >
        <button
          type="button"
          ref={trigger}
          className={styles.accountTrigger}
          aria-label={`Account menu for ${name}`}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          <span aria-hidden="true" className={styles.avatar}>
            {initials.toUpperCase()}
          </span>
          <span className={styles.person}>{shortName}</span>
          <ChevronsUpDown size={16} aria-hidden="true" />
        </button>
        {open && (
          <div id={id} className={styles.panel}>
            <div className={styles.panelPerson}>
              <span aria-hidden="true" className={styles.avatar}>
                {initials.toUpperCase()}
              </span>
              <div className={styles.identity}>
                <small className={styles.role}>
                  {account.accountRole === "admin"
                    ? "Administrator"
                    : "Scorekeeper"}
                </small>
                <strong>{name}</strong>
                {names.length > 0 && <small>{account.email}</small>}
              </div>
            </div>
            <div className={styles.section}>
              <label className={styles.theme}>
                Theme
                <span className={styles.selectFrame}>
                  <select
                    value={theme ?? "light"}
                    onChange={(e) => setTheme(e.target.value)}
                  >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="system">System</option>
                  </select>
                  <ChevronDown size={16} aria-hidden="true" />
                </span>
              </label>
            </div>
            {account.accountRole === "admin" && (
              <div className={styles.section}>
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setOpen(false);
                    setManaging(true);
                  }}
                >
                  <Trophy size={16} aria-hidden="true" />
                  Manage tournaments
                </button>
              </div>
            )}
            {canSwitch && (
              <div className={styles.section}>
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setOpen(false);
                    setSwitching(true);
                  }}
                >
                  <ArrowLeftRight size={16} aria-hidden="true" />
                  Switch tournament
                </button>
              </div>
            )}
            <div className={styles.section}>
              <button
                type="button"
                className={styles.menuItem}
                disabled={busy}
                onClick={() => void logout()}
              >
                <LogOut size={16} aria-hidden="true" />
                {busy ? "Signing out…" : "Sign out"}
              </button>
            </div>
          </div>
        )}
      </div>
      {switching && (
        <SwitchTournamentDialog
          onClose={() => setSwitching(false)}
          finalFocus={trigger}
        />
      )}
      {managing && (
        <ManageTournamentsDialog
          onClose={() => setManaging(false)}
          finalFocus={trigger}
        />
      )}
    </>
  );
}
