'use client';

import { useSyncExternalStore } from 'react';

// Data saver: videos don't start by themselves (they play when tapped), to save mobile data.
const KEY = 'saligue-data-saver';
const listeners = new Set<() => void>();

const read = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export function setDataSaver(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Storage blocked: the setting lasts until the page closes.
  }
  listeners.forEach((l) => l());
}

export const useDataSaver = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    read,
    () => false
  );

// Autoplay: videos start by themselves when they come on screen (feed, lessons, item pages, chats, replays), like
// TikTok; tapping one pauses or plays it. On unless the person turns it off in Settings, and always off with Data
// saver, which exists to save mobile data.
const AUTOPLAY_KEY = 'saligue-autoplay';
const readAutoplay = () => {
  try {
    return localStorage.getItem(AUTOPLAY_KEY) !== '0';
  } catch {
    return true;
  }
};

export function setAutoplay(on: boolean) {
  try {
    localStorage.setItem(AUTOPLAY_KEY, on ? '1' : '0');
  } catch {
    // Storage blocked: the setting lasts until the page closes.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The person's choice in Settings (true until they turn it off). */
export const useAutoplaySetting = () => useSyncExternalStore(subscribe, readAutoplay, () => true);

/** Whether videos should start by themselves now: the setting on, and Data saver off. */
export function useAutoplay() {
  const setting = useAutoplaySetting();
  const saver = useDataSaver();
  return setting && !saver;
}
