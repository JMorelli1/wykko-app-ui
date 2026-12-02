"use client";

import { Suspense, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { AccountRole } from "@/lib/auth/types";
import { parseTournamentId, tournamentHref } from "@/lib/tournaments/url";
import { useSession } from "../Session";
import { Button } from "../ui/button";

import styles from "./Menu.module.css";

const overview = { label: "Overview", href: "/overview" };
const tabs = {
  admin: [
    overview,
    { label: "Scorekeepers", href: "/scorekeepers" },
    { label: "Competitors", href: "/competitors" },
    { label: "Events", href: "/events" },
    { label: "Rings", href: "/rings" },
  ],
  scorekeeper: [overview, { label: "My Events", href: "/myevents" }],
};

function centerActiveTab(nav: HTMLElement | null) {
  if (
    !nav ||
    nav.scrollWidth <= nav.clientWidth ||
    !window.matchMedia("(max-width: 768px)").matches
  ) {
    return;
  }

  const activeTab = nav.querySelector('a[aria-current="page"]');
  if (!activeTab) return;

  const tabBounds = activeTab.getBoundingClientRect();
  const tabCenter = tabBounds.left + tabBounds.width / 2;
  const navCenter =
    nav.getBoundingClientRect().left + nav.clientLeft + nav.clientWidth / 2;

  nav.scrollBy({
    left: tabCenter - navCenter,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

function TournamentNavigation({ role }: { role: AccountRole }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const identity = parseTournamentId(params);
  const navigation = useRef<HTMLElement>(null);

  useEffect(() => {
    centerActiveTab(navigation.current);
  }, [pathname]);

  return (
    <nav
      ref={navigation}
      className={styles.tabs}
      aria-label={
        role === "admin" ? "Tournament navigation" : "Scorekeeper navigation"
      }
    >
      {tabs[role].map(({ label, href }) => {
        const active =
          pathname === href ||
          (href === "/overview"
            ? role === "admin" && pathname === "/admin"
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
            onNavigate={
              active ? () => centerActiveTab(navigation.current) : undefined
            }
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
      {status === "ready" && (
        <Suspense fallback={null}>
          <TournamentNavigation role={account.accountRole} />
        </Suspense>
      )}
    </div>
  );
}
