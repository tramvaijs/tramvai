import type { FunctionComponent } from 'react';
import React, { useEffect, useRef, useState } from 'react';
import { useIsomorphicLayoutEffect } from '@tinkoff/react-hooks';
import { Deferred } from '@tramvai/core';

import type { ViewTransitionState } from '../context';
import { RouteContext, RouterContext, UrlContext, ViewTransitionContext } from '../context';
import type { Navigation } from '../../../types';
import type { RouterProviderProps, RouterState } from './types';

let startTransition;

try {
  // eslint-disable-next-line import/no-unresolved, import/extensions
  startTransition = require('react').startTransition;
} catch {}

export const startReactTransition =
  typeof startTransition === 'function' && process.env.__TRAMVAI_REACT_TRANSITIONS === 'true'
    ? startTransition
    : (fn: () => void) => {
        fn();
      };

const startRouterTransition = (enabled: boolean | undefined, fn: () => void) => {
  if (enabled === undefined) {
    startReactTransition(fn);
  } else if (enabled && typeof startTransition === 'function') {
    startTransition(fn);
  } else {
    fn();
  }
};

interface PendingViewTransition {
  state: RouterState;
  view: Extract<ViewTransitionState, { isTransitioning: true }>;
  enableReactTransitions?: boolean;
  rendered: Deferred<void>;
}

const idleViewTransition: ViewTransitionState = { isTransitioning: false };

export const TransitionsProvider: FunctionComponent<RouterProviderProps> = ({
  router,
  enableReactTransitions,
  children,
}) => {
  // fallback to outdated router implementation
  const [state, setState] = useState<RouterState>(() => ({
    route: router.getLastRoute() ?? router.getCurrentRoute(),
    url: router.getLastUrl() ?? router.getCurrentUrl(),
  }));

  const [pending, setPending] = useState<PendingViewTransition | null>(null);
  const latestTransition = useRef<PendingViewTransition | null>(null);

  const updateRouterState = (navigation: Navigation) => {
    const enabled =
      typeof enableReactTransitions === 'function'
        ? enableReactTransitions()
        : enableReactTransitions;
    const nextState = { route: navigation.to, url: navigation.url };

    if (
      process.env.__TRAMVAI_VIEW_TRANSITIONS === 'true' &&
      typeof document.startViewTransition === 'function' &&
      navigation.viewTransition
    ) {
      latestTransition.current = {
        state: nextState,
        view: {
          isTransitioning: true,
          currentRoute: navigation.from,
          nextRoute: navigation.to,
          types: navigation.viewTransitionTypes,
        },
        enableReactTransitions: enabled,
        rendered: new Deferred<void>(),
      };
      setPending(latestTransition.current);
      return;
    }

    if (latestTransition.current !== null) {
      latestTransition.current = null;
      setPending(null);
    }
    startRouterTransition(enabled, () => setState(nextState));
  };

  useIsomorphicLayoutEffect(
    () => router.registerSyncHook('change', updateRouterState),
    [router, enableReactTransitions]
  );

  // The build flag is constant for the lifetime of the provider.
  if (process.env.__TRAMVAI_VIEW_TRANSITIONS === 'true') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useEffect(() => {
      if (pending === null || latestTransition.current !== pending) {
        return;
      }

      let finished = false;
      const update = () => {
        if (!finished && latestTransition.current === pending) {
          startRouterTransition(pending.enableReactTransitions, () => setState(pending.state));
        }
        return pending.rendered.promise;
      };
      const transition =
        window.ViewTransition && 'types' in window.ViewTransition.prototype
          ? document.startViewTransition({
              update,
              types: pending.view.types,
            })
          : document.startViewTransition(update);

      // Skipping an animation can reject ready even when the update succeeds.
      transition.ready.catch(() => {});

      const finish = () => {
        finished = true;
        if (latestTransition.current === pending) {
          latestTransition.current = null;
          setPending(null);
        }
      };
      transition.finished.then(finish, finish);

      return () => {
        if (!finished) {
          finished = true;
          pending.rendered.resolve();
          transition.skipTransition();
        }
      };
    }, [pending]);

    // eslint-disable-next-line react-hooks/rules-of-hooks
    useIsomorphicLayoutEffect(() => {
      // Match the exact update, including navigations that only change query or hash.
      if (state === pending?.state) {
        pending.rendered.resolve();
      }
    }, [state, pending]);
  }

  return (
    <RouterContext.Provider value={router}>
      <RouteContext.Provider value={state.route}>
        <UrlContext.Provider value={state.url}>
          <ViewTransitionContext.Provider value={pending?.view ?? idleViewTransition}>
            {children}
          </ViewTransitionContext.Provider>
        </UrlContext.Provider>
      </RouteContext.Provider>
    </RouterContext.Provider>
  );
};

TransitionsProvider.displayName = 'TinkoffRouterTransitionsProvider';
