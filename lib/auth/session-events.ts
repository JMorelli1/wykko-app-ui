"use client";

interface SessionEvents {
  onFocus: () => void;
  onRestore: () => void;
  onSessionChange: () => void;
  onVisible?: () => void;
}

/**
 * Subscribe to browser and cross-tab session events; return a function that removes subscriptions.
 * Useful doc for understanding the subscription: https://stevekinney.com/courses/enterprise-ui/broadcast-channel
 */
export function subscribeToSessionEvents({
  onFocus,
  onRestore,
  onSessionChange,
  onVisible,
}: SessionEvents) {
  // Only treat a page restored from the browser's back/forward cache as a restoration.
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) onRestore();
  };
  const onVisibility = () => {
    if (document.visibilityState === "visible") onVisible?.();
  };

  // Cross-tab notifications are optional when the browser lacks BroadcastChannel support.
  const channel =
    typeof BroadcastChannel === "undefined"
      ? undefined
      : new BroadcastChannel("wykko-session");
  if (channel) channel.onmessage = onSessionChange;
  window.addEventListener("focus", onFocus);
  window.addEventListener("pageshow", onPageShow);
  if (onVisible) document.addEventListener("visibilitychange", onVisibility);

  return () => {
    if (channel) {
      channel.onmessage = null;
      channel.close();
    }
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("pageshow", onPageShow);
    if (onVisible)
      document.removeEventListener("visibilitychange", onVisibility);
  };
}
