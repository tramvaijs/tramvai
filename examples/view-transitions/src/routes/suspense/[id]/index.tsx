import { Suspense, useLayoutEffect } from 'react';
import type { PageComponent } from '@tramvai/react';
import { useStoreSelector } from '@tramvai/state';
import { Link, useRoute } from '@tramvai/module-router';

import {
  SlowDataStore,
  getSlowDataAction,
  waitForSlowData,
} from '../../../actions/get-slow-data.action';
import { HeavyRender } from '../../../perf/HeavyRender';
import { mark } from '../../../perf/marks';

const SlowContent = ({ id }: { id: string }) => {
  const data = useStoreSelector(SlowDataStore, (state) => state[id]);

  useLayoutEffect(() => {
    mark('suspense content');
  }, [id]);

  if (!data) {
    // with `?actions=after` data is loaded after the navigation commit
    throw waitForSlowData(id);
  }

  return (
    <div
      className="rounded-lg p-8 text-white text-center"
      style={{ backgroundColor: `hsl(${(parseInt(id, 10) * 67) % 360} 65% 45%)` }}
    >
      <p className="text-xl font-semibold">Loaded data</p>
      <p className="text-9xl font-bold">{id}</p>
    </div>
  );
};

const Fallback = () => (
  <div className="rounded-lg p-8 text-center bg-gray-200 animate-pulse">
    <p className="text-xl font-semibold text-gray-500">Loading...</p>
    <p className="text-9xl font-bold text-gray-400">…</p>
  </div>
);

// navigations between `/suspense/:id` pages keep the same `Suspense` boundary visible,
// so with `reactTransitions` React will keep the leaving page instead of showing the fallback
const SuspensePage: PageComponent = () => {
  const { params } = useRoute();
  const id = parseInt(params.id, 10);

  return (
    <section className="c-desync--container py-8">
      <HeavyRender />
      <div className="container mx-auto max-w-screen-lg px-6 lg:px-0">
        <h2 className="font-bold text-3xl text-black tracking-tight mb-4">Suspense and actions</h2>
        <p className="mb-8 text-gray-700">
          Open with <code>?actions=after&amp;perf</code> to suspend the next page until the action
          is done.
        </p>

        <Suspense fallback={<Fallback />}>
          <SlowContent id={params.id} />
        </Suspense>

        <div className="mt-8 flex gap-4">
          {id > 1 && (
            <Link
              url={`/suspense/${id - 1}`}
              viewTransition
              viewTransitionTypes={['backwards']}
              className="text-pink-600 bg-gray-100 hover:bg-gray-200 rounded-full text-lg px-5 py-3"
            >
              &larr;
            </Link>
          )}
          <Link
            url={`/suspense/${id + 1}`}
            viewTransition
            viewTransitionTypes={['forwards']}
            className="text-pink-600 bg-gray-100 hover:bg-gray-200 rounded-full text-lg px-5 py-3"
          >
            &rarr;
          </Link>
          {/* to check interaction latency while the navigation is running */}
          <button
            type="button"
            className="ml-auto text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg text-lg px-5 py-3"
          >
            Click me during navigation
          </button>
        </div>
      </div>
    </section>
  );
};

SuspensePage.reducers = [SlowDataStore];
SuspensePage.actions = [getSlowDataAction];

export default SuspensePage;
