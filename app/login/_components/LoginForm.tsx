"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { ApiError } from "@/lib/api/errors";
import { announceSessionChange, createAuthClient } from "@/lib/auth/client";
import { authNotice, type AuthNotice } from "@/lib/auth/errors";
import { subscribeToSessionEvents } from "@/lib/auth/session-events";
import { landingPath } from "@/lib/auth/types";
import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import styles from "./LoginForm.module.css";
import type { LoginFormProps } from "./LoginForm.types";

/** Choose the initial message, giving a service outage priority over the redirect reason. */
const initialNotice = ({
  reason,
  unavailable,
}: LoginFormProps): AuthNotice | undefined => {
  if (unavailable) return authNotice(new ApiError("CONNECTION_ERROR"));

  switch (reason) {
    case "signed-out":
      return {
        title: "Signed out successfully.",
        message: "Your fields have been cleared.",
        tone: "success",
      };
    case "expired":
      return {
        title: "Please sign in again.",
        message: "Your session has ended. Sign in to continue.",
      };
    default:
      return undefined;
  }
};

/** Handle sign-in and detect sessions restored while the login page is open. */
export const LoginForm = ({ reason, unavailable = false }: LoginFormProps) => {
  // Keep one auth client (and its cached CSRF token) for this mounted form.
  const [client] = useState(createAuthClient);
  const [notice, setNotice] = useState<AuthNotice | undefined>(() =>
    initialNotice({ reason, unavailable }),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [invalidCredentials, setInvalidCredentials] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [destination, setDestination] = useState<string>();

  // State updates the UI; refs let async handlers read the latest submission status immediately.
  const submissionInProgress = useRef(false);
  const signInSucceeded = useRef(false);

  // Check on mount and browser session events without disrupting an active sign-in.
  useEffect(() => {
    let active = true;

    const checkExistingSession = async () => {
      if (submissionInProgress.current || signInSucceeded.current) return;
      try {
        const account = await client.me();
        // The form may have unmounted or started signing in while this request was running.
        if (
          !active ||
          submissionInProgress.current ||
          signInSucceeded.current
        ) {
          return;
        }
        window.location.replace(landingPath(account.accountRole));
      } catch {
        /* A failed background check must not interrupt form entry. */
      }
    };

    const unsubscribe = subscribeToSessionEvents({
      onFocus: () => void checkExistingSession(),
      onRestore: () => void checkExistingSession(),
      onSessionChange: () => {
        client.resetCsrf();
        void checkExistingSession();
      },
    });
    void checkExistingSession();

    // Remove event subscriptions when the form unmounts.
    return () => {
      active = false;
      unsubscribe();
    };
  }, [client]);

  /** Validate the fields, attempt sign-in, and show a recoverable error or a page content link. */
  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionInProgress.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") || "");
    const password = String(fields.get("password") || "");

    // Ask the user to correct whitespace rather than silently changing their credentials.
    if (email !== email.trim()) {
      setEmailError("Remove spaces before or after your email.");
      form.querySelector<HTMLInputElement>("#email")?.focus();
      return;
    }

    // Clear error state data when submission goes through.
    setEmailError(undefined);
    setNotice(undefined);
    setInvalidCredentials(false);
    submissionInProgress.current = true;
    setIsSubmitting(true);

    try {
      // Call login service on the api.
      const { account, csrfReady } = await client.login(email, password);

      signInSucceeded.current = true;
      form.reset();
      announceSessionChange();
      const path = landingPath(account.accountRole);

      if (csrfReady) {
        window.location.replace(path);
        return;
      }

      // Sign-in succeeded even if the follow-up CSRF token refresh failed.
      setDestination(path);
      setNotice({
        title: "You’re signed in.",
        message:
          "Sign-in succeeded, but we couldn’t finish setting up your connection. You can continue to your workspace.",
        tone: "success",
      });
    } catch (error) {
      setNotice(authNotice(error));
      setInvalidCredentials(
        error instanceof ApiError && error.code === "INVALID_CREDENTIALS",
      );

      // Preserve the email for retrying, but clear and focus the password field.
      const passwordInput = form.querySelector<HTMLInputElement>("#password");
      if (passwordInput) {
        passwordInput.value = "";
        passwordInput.focus();
      }
    } finally {
      submissionInProgress.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <h1 className={styles.heading}>
        {reason === "signed-out" && !destination
          ? "You’re signed out"
          : "Welcome back"}
      </h1>
      <p className={styles.subtitle}>Sign in to your tournament workspace.</p>
      {notice?.tone !== "success" && notice && <Alert {...notice} />}
      <Alert
        tone="success"
        title={notice?.tone === "success" ? notice.title : undefined}
        message={notice?.tone === "success" ? notice.message : undefined}
        autoDismiss={destination ? false : undefined}
      />
      {destination ? (
        <Button
          className={styles.submit}
          onClick={() => window.location.replace(destination)}
        >
          Continue to workspace
        </Button>
      ) : (
        <form
          onSubmit={handleSubmit}
          className={styles.form}
          aria-busy={isSubmitting}
        >
          <FormField
            id="email"
            name="email"
            label="Email"
            type="text"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={
              reason === "signed-out" ? "you@example.com" : "admin@example.com"
            }
            required
            readOnly={isSubmitting}
            error={emailError}
            aria-invalid={invalidCredentials}
          />
          <FormField
            id="password"
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            required
            readOnly={isSubmitting}
            aria-invalid={invalidCredentials}
          />
          <Button
            type="submit"
            disabled={isSubmitting}
            className={styles.submit}
          >
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      )}
      <p className={styles.help}>
        Need access or password help?
        <br />
        Contact your tournament administrator.
      </p>
    </>
  );
};
