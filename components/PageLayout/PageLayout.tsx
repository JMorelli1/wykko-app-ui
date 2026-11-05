"use client";

import type { ReactNode } from "react";
import styles from "./PageLayout.module.css";
import { useSession } from "../Session";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

type PageLayoutProps = {
  children: ReactNode;
};

export function PageLayout({ children }: PageLayoutProps) {
  const { busy, logout, notice } = useSession();
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Button disabled={busy} onClick={() => void logout()}>
          {busy ? "Signing out…" : "Sign out"}
        </Button>
      </header>

      <main className={styles.content}>
        {children}
        {notice && <Alert {...notice} />}
      </main>
    </div>
  );
}
