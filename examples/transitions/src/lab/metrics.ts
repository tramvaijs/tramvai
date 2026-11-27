import { useSyncExternalStore } from 'react';
import type { RouterPlugin } from '@tinkoff/router';

/**
 * Timeline of the last navigation, collected only from public signals,
 * so it works the same way on any router version and for any navigation type
 */

type Snapshot = {
  marks: Array<{ name: string; time: number }>;
  // renders, where RouterStore or `router.getLastRoute()` differ from `useRoute()`
  storeDesync: number;
  lastRouteDesync: number;
  longTasks: number[];
  interactions: number[];
  log: string[];
};

const isBrowser = typeof window !== 'undefined';

const empty = (): Snapshot => ({
  marks: [],
  storeDesync: 0,
  lastRouteDesync: 0,
  longTasks: [],
  interactions: [],
  log: [],
});

let current = empty();
let snapshot = current;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();

// panel is updated when the navigation is settled, to not interfere with the measured renders
const notify = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    snapshot = { ...current };
    listeners.forEach((listener) => listener());
  }, 300);
};

const reset = (name: string) => {
  current = empty();
  mark(name);
};

export const mark = (name: string) => {
  if (!isBrowser) {
    return;
  }

  current.marks.push({ name, time: performance.now() });
  // visible in the Timings track of the DevTools Performance panel
  performance.mark(`lab:${name}`);
  notify();
};

export const markOnce = (name: string) => {
  if (!current.marks.some((item) => item.name === name)) {
    mark(name);
  }
};

export const count = (key: 'storeDesync' | 'lastRouteDesync') => {
  current[key]++;
  notify();
};

export const log = (message: string) => {
  if (!isBrowser) {
    return;
  }

  const start = current.marks[0]?.time ?? performance.now();

  current.log.push(`+${Math.round(performance.now() - start)}ms ${message}`);
  notify();
};

export const useMetrics = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => snapshot
  );

const observe = (type: string, options: Record<string, any>, cb: (entry: any) => void) => {
  if (!PerformanceObserver.supportedEntryTypes?.includes(type)) {
    return;
  }

  new PerformanceObserver((list) => {
    const start = current.marks[0]?.time ?? Infinity;

    list.getEntries().forEach((entry) => {
      if (entry.startTime >= start) {
        cb(entry);
        notify();
      }
    });
  }).observe({ type, ...options });
};

export const labRouterPlugin: RouterPlugin = {
  apply(router) {
    if (!isBrowser) {
      return;
    }

    // only links start a new timeline, other clicks are measured as interactions
    document.addEventListener(
      'click',
      (event) => {
        if ((event.target as Element).closest?.('a[href^="/"]')) {
          reset('click');
        }
      },
      true
    );
    window.addEventListener('popstate', () => reset('popstate'), true);

    observe('longtask', {}, (entry) => current.longTasks.push(entry.duration));
    observe('event', { durationThreshold: 16 }, (entry) => {
      if (entry.interactionId) {
        current.interactions.push(entry.duration);
      }
    });

    router.registerHook('beforeResolve', async () => mark('router: start'));
    router.registerHook('beforeNavigate', async () => mark('router: beforeNavigate'));
    router.registerSyncHook('change', () => mark('router: commit'));
    router.registerHook('afterNavigate', async () => mark('router: afterNavigate'));

    // view transition phases, whoever starts it - router or React provider
    const startViewTransition = (document as any).startViewTransition?.bind(document);

    if (!startViewTransition) {
      return;
    }

    (document as any).startViewTransition = (arg: any) => {
      mark('vt: start');

      const update = typeof arg === 'function' ? arg : arg.update;
      const markedUpdate = () => {
        mark('vt: update callback');
        return update();
      };
      const transition = startViewTransition(
        typeof arg === 'function' ? markedUpdate : { ...arg, update: markedUpdate }
      );

      transition.updateCallbackDone.then(
        () => mark('vt: update callback done'),
        (error: Error) => mark(`vt: update callback failed (${error?.name})`)
      );
      transition.finished.then(
        () => mark('vt: finished'),
        () => mark('vt: skipped')
      );

      return transition;
    };
  },
};
