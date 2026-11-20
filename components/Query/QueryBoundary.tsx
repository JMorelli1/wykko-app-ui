"use client";

import { Component, Suspense, type ReactNode } from "react";
import { TournamentError, tournamentNotice } from "@/lib/tournaments/errors";
import { QueryErrorResetBoundary } from "@tanstack/react-query";

export function requestMessage(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "status" in error &&
    error.status === 404
  )
    return "Tournament or registration not found.";
  if (error instanceof TournamentError) {
    const notice = tournamentNotice(error, "open");
    return `${notice.title} ${notice.message}`;
  }
  return error instanceof Error ? error.message : "Please try again.";
}

class ErrorBoundary extends Component<
  {
    children: ReactNode;
    onReset: () => void;
    fallbackHeader?: ReactNode;
  },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error)
      return (
        <>
          {this.props.fallbackHeader}
          <div role="alert">
            <p>{requestMessage(this.state.error)}</p>
            <button
              type="button"
              onClick={() => {
                this.props.onReset();
                this.setState({ error: null });
              }}
            >
              Try again
            </button>
          </div>
        </>
      );
    return this.props.children;
  }
}

export function QueryBoundary({
  children,
  loading,
  fallbackHeader,
}: {
  children: ReactNode;
  loading: string;
  fallbackHeader?: ReactNode;
}) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary onReset={reset} fallbackHeader={fallbackHeader}>
          <Suspense
            fallback={
              <>
                {fallbackHeader}
                <p role="status">{loading}</p>
              </>
            }
          >
            {children}
          </Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
