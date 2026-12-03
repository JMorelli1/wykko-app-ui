import { clsx } from "cn";
import Image from "next/image";
import styles from "./Logo.module.css";

const width = 180;
const height = 79.2001;

/**
 * The RingReady mark in both color schemes. Both images render and CSS shows
 * the one for the active theme, so there is no flash before hydration.
 */
export function Logo({
  className,
  eager,
}: {
  className?: string;
  /** Load immediately, for a logo that is above the fold. */
  eager?: boolean;
}) {
  const loading = eager ? "eager" : undefined;
  return (
    <span className={clsx(styles.logo, className)}>
      <Image
        src="/images/auth/ring-ready.svg"
        alt="RingReady"
        width={width}
        height={height}
        loading={loading}
        className={styles.light}
      />
      <Image
        src="/images/auth/ring-ready-dark.svg"
        alt=""
        aria-hidden="true"
        width={width}
        height={height}
        loading={loading}
        className={styles.dark}
      />
    </span>
  );
}
