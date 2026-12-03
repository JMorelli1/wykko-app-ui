import { subscribeToSessionEvents } from "@/lib/auth/session-events";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

test("handles session events and removes listeners and channel handlers on cleanup", () => {
  const close = vi.fn();
  const channel = { onmessage: null as (() => void) | null, close };
  vi.stubGlobal(
    "BroadcastChannel",
    vi.fn(function () {
      return channel;
    }),
  );
  const onFocus = vi.fn();
  const onRestore = vi.fn();
  const onVisible = vi.fn();
  const onSessionChange = vi.fn();
  const unsubscribe = subscribeToSessionEvents({
    onFocus,
    onRestore,
    onVisible,
    onSessionChange,
  });
  window.dispatchEvent(new Event("focus"));
  window.dispatchEvent(
    new PageTransitionEvent("pageshow", { persisted: false }),
  );
  expect(onRestore).not.toHaveBeenCalled();
  window.dispatchEvent(
    new PageTransitionEvent("pageshow", { persisted: true }),
  );
  document.dispatchEvent(new Event("visibilitychange"));
  channel.onmessage!();
  expect(onFocus).toHaveBeenCalledTimes(1);
  expect(onRestore).toHaveBeenCalledTimes(1);
  expect(onVisible).toHaveBeenCalledTimes(1);
  expect(onSessionChange).toHaveBeenCalledTimes(1);
  unsubscribe();
  window.dispatchEvent(new Event("focus"));
  window.dispatchEvent(
    new PageTransitionEvent("pageshow", { persisted: true }),
  );
  document.dispatchEvent(new Event("visibilitychange"));
  expect(onFocus).toHaveBeenCalledTimes(1);
  expect(onRestore).toHaveBeenCalledTimes(1);
  expect(onVisible).toHaveBeenCalledTimes(1);
  expect(channel.onmessage).toBeNull();
  expect(close).toHaveBeenCalledTimes(1);
});

test("focus and history restoration still work without BroadcastChannel", () => {
  vi.stubGlobal("BroadcastChannel", undefined);
  const onFocus = vi.fn();
  const onRestore = vi.fn();
  const unsubscribe = subscribeToSessionEvents({
    onFocus,
    onRestore,
    onSessionChange: vi.fn(),
  });
  window.dispatchEvent(new Event("focus"));
  window.dispatchEvent(
    new PageTransitionEvent("pageshow", { persisted: true }),
  );
  expect(onFocus).toHaveBeenCalledTimes(1);
  expect(onRestore).toHaveBeenCalledTimes(1);
  unsubscribe();
});
