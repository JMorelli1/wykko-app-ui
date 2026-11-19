"use client";

import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { parseTournamentId, tournamentHref } from "@/lib/tournaments/url";
import { useSession } from "../Session";
import { Button } from "../ui/button";

import styles from "./Menu.module.css";

const tabs = [
  { label: "Overview", href: "/overview" },
  { label: "Scorekeepers", href: "/scorekeepers" },
  { label: "Competitors", href: "/competitors" },
  { label: "Events", href: "/events" },
  { label: "Rings", href: "/rings" },
];

function TournamentNavigation() {
  const pathname = usePathname();
  const params = useSearchParams();
  const identity = parseTournamentId(params);
  return (
    <nav className={styles.tabs} aria-label="Tournament navigation">
      {tabs.map(({ label, href }) => {
        const active =
          pathname === href ||
          (href === "/overview"
            ? pathname === "/admin"
            : pathname.startsWith(`${href}/`)) ||
          (href === "/competitors" &&
            /^\/tournaments\/[^/]+\/competitors\/?$/.test(pathname));
        return (
          <Link
            key={href}
            href={
              identity.status === "valid"
                ? tournamentHref(href, params, identity.id)
                : href
            }
            aria-current={active ? "page" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export default function Menu() {
  const { account, status, busy, logout } = useSession();
  const admin = status === "ready" && account.accountRole === "admin";
  return (
    <div className={styles.menu}>
      <div className={styles.topRow}>
        <div className={styles.brand}>
          <Image
            src="/images/auth/ring-ready.svg"
            alt="RingReady"
            width={125}
            height={55}
            priority
          />
        </div>
        <Button disabled={busy} onClick={() => void logout()}>
          {busy ? "Signing out…" : "Sign out"}
        </Button>
      </div>
      {admin && (
        <Suspense fallback={null}>
          <TournamentNavigation />
        </Suspense>
      )}
    </div>
  );
}
