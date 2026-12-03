"use client";

import { useSession } from "@/components/Session";
import { ChevronsUpDown, LogOut } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useRef, useState } from "react";
import styles from "./AccountMenu.module.css";

export function AccountMenu() {
  const { account, busy, logout } = useSession();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const id = useId();
  const names = [account.firstName?.trim(), account.lastName?.trim()].filter(
    (name): name is string => Boolean(name),
  );
  const name = names.join(" ") || account.email;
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
        <span className={styles.person}>
          <strong>{name}</strong>
          <small>{names.length ? account.email : account.accountRole}</small>
        </span>
        <ChevronsUpDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} className={styles.panel}>
          <div className={styles.panelPerson}>
            <strong>{name}</strong>
            {names.length > 0 && <small>{account.email}</small>}
            <small className={styles.role}>
              {account.accountRole === "admin"
                ? "Administrator"
                : "Scorekeeper"}
            </small>
          </div>
          <label className={styles.theme}>
            Theme
            <select
              value={theme ?? "light"}
              onChange={(e) => setTheme(e.target.value)}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
              <option value="system">System</option>
            </select>
          </label>
          <button
            type="button"
            className={styles.logout}
            disabled={busy}
            onClick={() => void logout()}
          >
            <LogOut size={16} aria-hidden="true" />
            {busy ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
    </div>
  );
}
