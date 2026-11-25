import { declareAction, Deferred } from '@tramvai/core';
import { createEvent, createReducer } from '@tramvai/state';
import { ROUTER_TOKEN } from '@tramvai/tokens-router';

import { mark, suspenseDelay } from '../perf/marks';

export const slowDataLoaded = createEvent<{ id: string; loadedAt: number }>('slow data loaded');

export const SlowDataStore = createReducer<Record<string, { id: string; loadedAt: number }>>(
  'slowData',
  {}
).on(slowDataLoaded, (state, payload) => ({
  ...state,
  [payload.id]: payload,
}));

const pending = new Map<string, Deferred<void>>();

// promise for Suspense in the component, resolved by the action
export const waitForSlowData = (id: string) => {
  if (!pending.has(id)) {
    pending.set(id, new Deferred<void>());
  }

  return pending.get(id)!.promise;
};

export const getSlowDataAction = declareAction({
  name: 'get-slow-data',
  async fn() {
    mark('action get-slow-data');

    // `getCurrentRoute` is the next route in both actions modes
    const { id } = this.deps.router.getCurrentRoute().params;

    await new Promise((resolve) => setTimeout(resolve, suspenseDelay));

    this.dispatch(slowDataLoaded({ id, loadedAt: Date.now() }));

    mark('action get-slow-data done');

    waitForSlowData(id);
    pending.get(id)!.resolve();
  },
  deps: {
    router: ROUTER_TOKEN,
  },
  conditions: {
    dynamic: true,
  },
});
