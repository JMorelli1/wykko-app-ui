import { vi } from "vitest";

/** Replace window.location with a spy so redirects can be asserted (same approach as the session tests). */
export function stubLocationReplace() {
  const replace = vi.fn();
  vi.stubGlobal(
    "window",
    new Proxy(window, {
      get(target, property) {
        if (property === "location") return { replace };
        return Reflect.get(target, property);
      },
    }),
  );
  return replace;
}

/** A promise the test resolves or rejects by hand, to observe in-flight states. */
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Intl may use a narrow no-break space before AM/PM; compare with a plain space. */
export const plain = (text: string | null) =>
  (text ?? "").replace(/\u202f/g, " ");
