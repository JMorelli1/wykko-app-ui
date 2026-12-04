"use client";

import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import styles from "./alert.module.css";

type AlertProps = {
  title?: ReactNode;
  message?: ReactNode;
  tone?: "error" | "warning" | "info" | "success" | "empty" | "loading";
  action?: ReactNode;
  autoDismiss?: false;
};

const icons = {
  error: CircleAlert,
  warning: TriangleAlert,
  success: CircleCheck,
  info: Info,
};

const SUCCESS_DURATION_MS = 5_000;

export function Alert({
  title,
  message,
  tone = "error",
  action,
  autoDismiss,
}: AlertProps) {
  const hasText = Boolean(title || message);
  const timed =
    hasText && tone === "success" && autoDismiss !== false && !action;
  const [notice, setNotice] = useState({
    title,
    message,
    timed,
    expired: false,
  });

  if (
    notice.title !== title ||
    notice.message !== message ||
    notice.timed !== timed
  ) {
    setNotice({ title, message, timed, expired: false });
  }

  useEffect(() => {
    if (!notice.timed || notice.expired) return;
    const timer = window.setTimeout(() => {
      setNotice((current) =>
        current === notice ? { ...current, expired: true } : current,
      );
    }, SUCCESS_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const visible = (hasText || Boolean(action)) && !notice.expired;

  const Icon = tone === "empty" || tone === "loading" ? undefined : icons[tone];

  return (
    <div className={styles.alert} data-tone={tone} data-visible={visible}>
      {visible && Icon && <Icon className={styles.icon} aria-hidden="true" />}
      <div role={tone === "error" ? "alert" : "status"}>
        {visible && (
          <>
            {title && <div className={styles.title}>{title}</div>}
            {message && <div>{message}</div>}
          </>
        )}
      </div>
      {visible && action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
