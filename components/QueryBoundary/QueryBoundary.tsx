"use client";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import { Component, Suspense, type ReactNode } from "react";
import { tournamentNotice } from "@/lib/tournaments/errors";
import { QueryErrorResetBoundary } from "@tanstack/react-query";

export function requestMessage(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "status" in error &&
    error.status === 404
  )
    return "Tournament or registration not found.";
  return error instanceof Error ? error.message : "Please try again.";
}

function tournamentRequestMessage(error: unknown) {
  if (error instanceof ApiError && error.status !== 404) {
    const notice = tournamentNotice(error, "open");
    return `${notice.title} ${notice.message}`;
  }
  return requestMessage(error);
}

class ErrorBoundary extends Component<
  {
    children: ReactNode;
    onReset: () => void;
    formatError: (error: unknown) => string;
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
          <Alert
            message={this.props.formatError(this.state.error)}
            action={
              <Button
                variant="outline"
                type="button"
                onClick={() => {
                  this.props.onReset();
                  this.setState({ error: null });
                }}
              >
                Try again
              </Button>
            }
          />
        </>
      );
    return this.props.children;
  }
}

export function QueryBoundary({
  children,
  loading,
  fallbackHeader,
  formatError = tournamentRequestMessage,
}: {
  children: ReactNode;
  loading: string;
  formatError?: (error: unknown) => string;
  fallbackHeader?: ReactNode;
}) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          fallbackHeader={fallbackHeader}
          formatError={formatError}
        >
          <Suspense
            fallback={
              <>
                {fallbackHeader}
                <Alert tone="loading" message={loading} />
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
