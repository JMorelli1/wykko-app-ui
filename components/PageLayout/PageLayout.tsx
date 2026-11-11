"use client";

import type { ReactNode } from "react";

import Menu from "../Menu";
import { useSession } from "../Session/Session.provider";
import { Alert } from "../ui/alert";
import styles from "./PageLayout.module.css";

type PageLayoutProps = {
  children: ReactNode;
  showMenu?: boolean;
};

// Used to show users if there is a problem logging them out of the api.
function SessionNotice() {
  const { notice } = useSession();
  return notice ? <Alert {...notice} /> : null;
}

export function PageLayout({ children, showMenu = true }: PageLayoutProps) {
  return (
    <div className={styles.page}>
      {showMenu && (
        <header className={styles.header}>
          <Menu />
        </header>
      )}
      <main className={styles.content}>
        {showMenu && <SessionNotice />}
        {children}
      </main>
    </div>
  );
}
