import { useSyncExternalStore } from 'react';

export type Settings = {
  // `viewTransition` prop of all links
  viewTransition: boolean;
  animationDuration: number;
  // `ROUTER_REACT_TRANSITIONS_ENABLED`, applied after page reload
  reactTransitions: boolean;
  // `ROUTER_SPA_ACTIONS_RUN_MODE_TOKEN`, applied after page reload
  actionsMode: 'before' | 'after';
  // `key` on Suspense boundaries, so React treats them as new on every page
  keyedSuspense: boolean;
  // render "More like this" block from a lazy chunk, loaded once for every movie
  lazyChunk: boolean;
  // delay of the reviews action and lazy chunk
  delay: number;
  // blocking render work of the movie page
  heavyRender: number;
  panelOpen: boolean;
};

const STORAGE_KEY = 'transitions-lab';

export const defaultSettings: Settings = {
  viewTransition: true,
  animationDuration: 400,
  reactTransitions: false,
  actionsMode: 'before',
  keyedSuspense: false,
  lazyChunk: false,
  delay: 1000,
  heavyRender: 0,
  panelOpen: true,
};

const isBrowser = typeof window !== 'undefined';

let settings: Settings = defaultSettings;

if (isBrowser) {
  try {
    settings = { ...defaultSettings, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {}
}

// settings, applied only on page load
export const initialSettings = settings;

const listeners = new Set<() => void>();

export const getSettings = () => settings;

export const updateSettings = (patch: Partial<Settings>) => {
  settings = { ...settings, ...patch };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  listeners.forEach((listener) => listener());
};

export const subscribeSettings = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// server and hydration render use default settings
export const useSettings = () =>
  useSyncExternalStore(subscribeSettings, getSettings, () => defaultSettings);
