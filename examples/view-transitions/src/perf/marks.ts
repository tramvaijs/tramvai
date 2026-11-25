import type { RouterPlugin } from '@tinkoff/router';

/**
 * Timeline of view transitions, for comparison of different router setups.
 *
 * Query parameters, read once on app load, so they are kept for all SPA navigations:
 * - `?perf` - log the timeline of every view transition to the console
 * - `?actions=after` - run page actions after the navigation commit
 * - `?heavy=200` - add 200ms of blocking render work to every page render, split in many components
 * - `?delay=1000` - delay of the action on `/suspense/:id` page
 *
 * `reactTransitions` flag is enabled with `experiments.reactTransitions` in `tramvai.json`.
 * Use CPU throttling in DevTools to make the difference more visible.
 */

const isBrowser = typeof window !== 'undefined';
const query = isBrowser ? new URLSearchParams(window.location.search) : null;

const logEnabled = query?.has('perf') ?? false;

export const spaActionsMode = query?.get('actions') === 'after' ? 'after' : 'before';

export const heavyRenderTime = Number(query?.get('heavy') ?? 0);

export const suspenseDelay = isBrowser ? Number(query?.get('delay') ?? 1000) : 0;

const reactTransitions = process.env.__TRAMVAI_REACT_TRANSITIONS === 'true';

let marks: Array<{ name: string; time: number }> = [];
let desyncRenders = 0;
let longTasks: number[] = [];
let interactions: number[] = [];

const reset = (name: string) => {
  marks = [];
  desyncRenders = 0;
  longTasks = [];
  interactions = [];
  mark(name);
};

export const mark = (name: string) => {
  if (!isBrowser) {
    return;
  }

  marks.push({ name, time: performance.now() });
  // visible in the Timings track of the DevTools Performance panel
  performance.mark(`vt:${name}`);
};

// render of the component, where router store and `useRoute` point to different routes
export const markDesyncRender = () => {
  desyncRenders++;
};

const find = (name: string) => marks.find((item) => item.name === name);

const measure = (name: string, from: string, to: string) => {
  const start = find(from);
  const end = find(to);

  if (start && end) {
    performance.measure(`vt:${name}`, { start: start.time, end: end.time });
  }
};

const round = (value: number) => Math.round(value * 10) / 10;

const duration = (from: string, to: string) => {
  const start = find(from);
  const end = find(to);

  return start && end ? round(end.time - start.time) : '-';
};

const observe = (type: string, options: Record<string, any>, cb: (entry: any) => void) => {
  if (!PerformanceObserver.supportedEntryTypes?.includes(type)) {
    return;
  }

  new PerformanceObserver((list) => {
    const start = marks[0]?.time ?? Infinity;

    list.getEntries().forEach((entry) => {
      // only entries of the current navigation
      if (entry.startTime >= start) {
        cb(entry);
      }
    });
  }).observe({ type, ...options });
};

const report = () => {
  measure('before snapshot', marks[0].name, 'startViewTransition');
  measure('snapshot', 'startViewTransition', 'update callback');
  measure('render', 'update callback', 'update callback done');
  measure('animation', 'update callback done', 'finished');
  measure('content', marks[0].name, 'suspense content');

  if (logEnabled) {
    const start = marks[0].time;

    // eslint-disable-next-line no-console
    console.log(
      `[vt] reactTransitions: ${reactTransitions}, actions: ${spaActionsMode}, heavy: ${heavyRenderTime}ms, delay: ${suspenseDelay}ms`
    );
    const rows: Array<{ event: string; ms: number | string | null }> = marks.map(
      ({ name, time }) => ({ event: name, ms: round(time - start) })
    );

    rows.push(
      { event: '--- summary ---', ms: null },
      // how long the page was frozen by the browser
      {
        event: 'frozen (update callback)',
        ms: duration('update callback', 'update callback done'),
      },
      { event: 'click to next page', ms: duration(marks[0].name, 'update callback done') },
      // only for `/suspense/:id` page
      { event: 'click to suspense content', ms: duration(marks[0].name, 'suspense content') },
      { event: 'long tasks count', ms: longTasks.length },
      { event: 'long tasks total', ms: round(longTasks.reduce((sum, item) => sum + item, 0)) },
      { event: 'long task max', ms: round(Math.max(0, ...longTasks)) },
      // clicks and key presses while the navigation is running
      { event: 'max interaction latency', ms: round(Math.max(0, ...interactions)) },
      { event: 'desync renders', ms: desyncRenders }
    );

    // eslint-disable-next-line no-console
    console.table(rows);
  }
};

export const perfRouterPlugin: RouterPlugin = {
  apply(router) {
    if (!isBrowser) {
      return;
    }

    // only links start a new timeline, other clicks are measured as interactions with the page
    document.addEventListener(
      'click',
      (event) => {
        if ((event.target as Element).closest?.('a')) {
          reset('click');
        }
      },
      true
    );
    window.addEventListener('popstate', () => reset('popstate'), true);

    observe('longtask', { buffered: false }, (entry) => {
      longTasks.push(entry.duration);
    });
    observe('event', { durationThreshold: 16, buffered: false }, (entry) => {
      if (entry.interactionId) {
        interactions.push(entry.duration);
      }
    });

    router.registerHook('beforeNavigate', async () => mark('beforeNavigate'));
    router.registerSyncHook('change', () => mark('change'));
    router.registerHook('afterNavigate', async () => mark('afterNavigate'));

    // view transitions typings are not available in the example
    const doc = document as any;
    const startViewTransition = doc.startViewTransition?.bind(document);

    if (!startViewTransition) {
      return;
    }

    doc.startViewTransition = (arg: any) => {
      mark('startViewTransition');

      const update = typeof arg === 'function' ? arg : arg.update;
      const markedUpdate = () => {
        mark('update callback');
        return update();
      };
      const transition = startViewTransition(
        typeof arg === 'function' ? markedUpdate : { ...arg, update: markedUpdate }
      );

      transition.updateCallbackDone.then(
        () => mark('update callback done'),
        // e.g. timeout of the update callback
        (error: Error) => mark(`update callback failed: ${error?.name}`)
      );
      transition.finished
        .then(
          () => mark('finished'),
          () => mark('skipped')
        )
        .then(report);

      return transition;
    };
  },
};
