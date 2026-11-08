"use client";

import type { ReactNode } from "react";

import Menu from "../Menu";
import styles from "./PageLayout.module.css";

type PageLayoutProps = {
  children: ReactNode;
};

export function PageLayout({ children }: PageLayoutProps) {
  return (
    <div className={styles.page}>
        <header className={styles.header}>
          <Menu />
        </header>
      <main className={styles.content}>
        {children}
      </main>
    </div>
  );
}
