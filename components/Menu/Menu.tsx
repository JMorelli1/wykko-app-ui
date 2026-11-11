"use client";

import { useSession } from "../Session";
import { Button } from "../ui/button";

import styles from "./Menu.module.css";

export default function Menu() {
  const { busy, logout } = useSession();
  return (
    <div className={styles.menu}>
      {/* Menu header */}
      <h1>Menu</h1>
      <Button disabled={busy} onClick={() => void logout()}>
        {busy ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
