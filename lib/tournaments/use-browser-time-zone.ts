import { useSyncExternalStore } from "react";
import { browserTimeZone } from "./datetime";

const subscribe = () => () => {};

/** The browser's time zone; undefined while rendering on the server so server and browser HTML match. */
export function useBrowserTimeZone(): string | undefined {
  return useSyncExternalStore(subscribe, browserTimeZone, () => undefined);
}
