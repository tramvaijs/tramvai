import { useEffect, useLayoutEffect } from 'react';
import { useStore } from '@tramvai/state';
import { RouterStore, useRoute, useRouter } from '@tramvai/module-router';

import { count, log, mark, markOnce } from './metrics';
import { useSettings } from './settings';

// rendered in the layout, compares router state from different sources on every render
export function RouteProbe() {
  const route = useRoute();
  const router = useRouter();
  const { currentRoute } = useStore(RouterStore);

  if (currentRoute && currentRoute.actualPath !== route.actualPath) {
    count('storeDesync');
  }
  if (router.getLastRoute()?.actualPath !== route.actualPath) {
    count('lastRouteDesync');
  }

  useLayoutEffect(() => {
    mark('react: commit');
    requestAnimationFrame(() => setTimeout(() => mark('react: next frame')));
  }, [route.actualPath]);

  return null;
}

// code of the page outside of React render, e.g. timers or subscriptions,
// which should not see the next route while the page is still displayed
export function useLeakWatcher(path: string) {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      const last = router.getLastRoute()?.actualPath;

      if (last !== path) {
        markOnce('leak: old page sees next route');
      }
    }, 4);

    return () => {
      clearInterval(timer);
      log(`cleanup of ${path}: getLastRoute() = ${router.getLastRoute()?.actualPath}`);
    };
  }, [path, router]);
}

const CHUNKS = 50;

// every chunk is a separate component, so React can yield between them in a transition
const Chunk = ({ ms }: { ms: number }) => {
  const end = performance.now() + ms;

  while (performance.now() < end) {
    // blocking work
  }

  return null;
};

export function HeavyRender() {
  const { heavyRender } = useSettings();

  if (!heavyRender) {
    return null;
  }

  return (
    <>
      {Array.from({ length: CHUNKS }, (_, index) => (
        <Chunk key={index} ms={heavyRender / CHUNKS} />
      ))}
    </>
  );
}
