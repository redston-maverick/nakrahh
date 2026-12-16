"use client";

import { useSyncExternalStore } from "react";

/** The only thing kept in localStorage: which schedule view was open last. */
export type ScheduleView = "day" | "week" | "month";

const KEY = "nakrahh.schedule-view";
const VIEWS: ScheduleView[] = ["day", "week", "month"];

export function loadScheduleView(): ScheduleView | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return VIEWS.includes(value as ScheduleView) ? (value as ScheduleView) : null;
  } catch {
    return null;
  }
}

export function saveScheduleView(view: ScheduleView): void {
  try {
    window.localStorage.setItem(KEY, view);
  } catch {
    // Private mode or blocked storage: the app works fine without the preference.
  }
}

const subscribe = () => () => {};
const serverSnapshot = () => null;

/** The saved view, read on the client only so server and browser render the same markup. */
export function useSavedScheduleView(): ScheduleView | null {
  return useSyncExternalStore(subscribe, loadScheduleView, serverSnapshot);
}
