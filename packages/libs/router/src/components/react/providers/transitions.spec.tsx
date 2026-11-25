/**
 * @jest-environment @tramvai/test-unit-jest/lib/jsdom-environment
 */
import type { Navigation } from '../../../types';
import type { Router as BrowserRouter } from '../../../router/browser';

// React scheduler captures timers on import, so load it only after switching to real timers
jest.useRealTimers();

process.env.__TRAMVAI_VIEW_TRANSITIONS = 'true';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

// view transitions should work the same way with and without `reactTransitions` flag
describe.each(['false', 'true'])('react/TransitionsProvider, reactTransitions: %s', (flag) => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  let React: typeof import('react');
  let render: typeof import('@testing-library/react').render;
  let parse: typeof import('@tinkoff/url').parse;
  let Router: typeof import('../../../router/browser').Router;
  let useRoute: typeof import('../useRoute').useRoute;
  let useViewTransition: typeof import('../useViewTransition').useViewTransition;
  let TransitionsProvider: typeof import('./transitions').TransitionsProvider;

  // flags are read on module initialization, testing library also registers hooks on import,
  // so modules are loaded synchronously in describe body
  process.env.__TRAMVAI_REACT_TRANSITIONS = flag;

  jest.isolateModules(() => {
    React = require('react');
    ({ render } = require('@testing-library/react'));
    ({ parse } = require('@tinkoff/url'));
    ({ Router } = require('../../../router/browser'));
    ({ useRoute } = require('../useRoute'));
    ({ useViewTransition } = require('../useViewTransition'));
    ({ TransitionsProvider } = require('./transitions'));
  });
  /* eslint-enable @typescript-eslint/no-var-requires */

  delete process.env.__TRAMVAI_REACT_TRANSITIONS;

  let router: BrowserRouter;
  let update: () => Promise<void>;
  let resolveFinished: () => void;
  let storeRoute: string;
  let storeListener: () => void;
  // every render of the page, with router state from different sources
  let renders: Array<{
    context: string;
    store: string;
    last: string;
    isTransitioning: boolean;
  }>;
  let domOnTransitionStart: string;

  const useStoreRoute = () =>
    React.useSyncExternalStore(
      (cb: () => void) => {
        storeListener = cb;
        return () => {};
      },
      () => storeRoute
    );

  const Page = () => {
    const route = useRoute();
    const store = useStoreRoute();
    const { isTransitioning } = useViewTransition('/child1/');

    renders.push({
      context: route.actualPath,
      store,
      last: router.getLastRoute().actualPath,
      isTransitioning,
    });

    return (
      <div id="page" className={isTransitioning ? 'transitioning' : ''}>
        {route.actualPath}
      </div>
    );
  };

  const expectRendersInSync = () => {
    // page was never rendered with the route from the other page in store or router
    for (const item of renders) {
      expect(item).toMatchObject({ store: item.context, last: item.context });
    }
  };

  beforeEach(async () => {
    renders = [];
    storeRoute = '/';
    window.history.replaceState({}, '', '/');

    router = new Router({
      routes: [
        { name: 'root', path: '/' },
        { name: 'child1', path: '/child1/' },
      ],
      enableViewTransitions: true,
    });

    // same as RouterStore, updated in the `change` hook
    router.registerSyncHook('change', (navigation: Navigation) => {
      storeRoute = navigation.to.actualPath;
      storeListener?.();
    });

    await router.rehydrate({
      type: 'navigate',
      to: { name: 'root', path: '/', actualPath: '/', params: {} },
      url: parse('http://localhost/'),
    });
    await router.start();

    document.startViewTransition = jest.fn((cb: () => void | Promise<void>) => {
      domOnTransitionStart = document.body.innerHTML;

      return {
        ready: Promise.resolve(),
        finished: new Promise<void>((resolve) => {
          resolveFinished = resolve;
        }),
        updateCallbackDone: new Promise<void>((resolve) => {
          update = async () => {
            await cb();
            resolve();
          };
        }),
        skipTransition: jest.fn(),
      };
    }) as any;

    // router updates React state outside of act, as in the real application
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = false;
  });

  afterEach(() => {
    router.unsubscribe();
    delete document.startViewTransition;
  });

  it('should render next page synchronously inside the update callback', async () => {
    const { container } = render(
      <TransitionsProvider router={router}>
        <Page />
      </TransitionsProvider>
    );

    let navigated = false;

    router.navigate({ url: '/child1/', viewTransition: true }).then(() => {
      navigated = true;
    });

    await flush();

    expect(document.startViewTransition).toHaveBeenCalledTimes(1);
    // view transition state is applied to the leaving page before the snapshot
    expect(domOnTransitionStart).toContain('class="transitioning"');
    expect(navigated).toBe(false);
    expect(container.textContent).toBe('/');

    const updated = update();

    // DOM is updated in the same task with navigation commit
    expect(container.textContent).toBe('/child1/');
    expect(router.getLastRoute().actualPath).toBe('/child1/');

    await updated;
    await flush();

    expect(navigated).toBe(true);
    expectRendersInSync();

    resolveFinished();
    await flush();

    expect(container.querySelector('#page').className).toBe('');
  });

  it('should not wait for suspended next page in the update callback', async () => {
    let loaded = false;
    let resolveData: () => void;
    const data = new Promise<void>((resolve) => {
      resolveData = () => {
        loaded = true;
        resolve();
      };
    });

    const Data = () => {
      const route = useRoute();

      if (route.actualPath === '/child1/' && !loaded) {
        throw data;
      }

      return <div id="data">{route.actualPath}</div>;
    };

    // boundary is already visible, so React transition would keep the leaving page instead of fallback
    const { container } = render(
      <TransitionsProvider router={router}>
        <Page />
        <React.Suspense fallback={<div id="fallback" />}>
          <Data />
        </React.Suspense>
      </TransitionsProvider>
    );

    router.navigate({ url: '/child1/', viewTransition: true });

    await flush();

    let updated = false;

    update().then(() => {
      updated = true;
    });

    await flush();

    expect(updated).toBe(true);
    expect(container.querySelector('#page').textContent).toBe('/child1/');
    expect(container.querySelector('#fallback')).not.toBeNull();
    expectRendersInSync();

    resolveData();
    // React throttles the reveal of suspended content after the fallback
    await new Promise<void>((resolve) => setTimeout(resolve, 500));

    expect(container.querySelector('#data').textContent).toBe('/child1/');
  });
});
