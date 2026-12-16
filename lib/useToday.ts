"use client";

import { useSyncExternalStore } from "react";
import { type ISODate, todayISO } from "./dates";

const subscribe = () => () => {};
const serverSnapshot = () => null;

/** Today's date in the browser's local time. Null while rendering on the server, so the server never guesses. */
export function useToday(): ISODate | null {
  return useSyncExternalStore(subscribe, todayISO, serverSnapshot);
}
