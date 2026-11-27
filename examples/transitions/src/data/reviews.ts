import { declareAction, Deferred } from '@tramvai/core';
import { createEvent, createReducer } from '@tramvai/state';
import { ROUTER_TOKEN } from '@tramvai/tokens-router';

import { log, mark } from '../lab/metrics';
import { getSettings } from '../lab/settings';

export type Review = { author: string; rating: number; text: string };

const authors = ['Alex', 'Maria', 'Ivan', 'Sofia', 'Leo', 'Nina'];
const texts = [
  'Beautiful from the first frame to the last one.',
  'Slow in the middle, but the ending is worth it.',
  'I would watch it again just for the soundtrack.',
  'Not my genre, still could not look away.',
];

const createReviews = (id: string): Review[] =>
  [0, 1, 2].map((index) => {
    const seed = Number(id) + index;

    return {
      author: authors[seed % authors.length],
      rating: 3 + (seed % 3),
      text: texts[seed % texts.length],
    };
  });

const reviewsLoaded = createEvent<{ id: string; reviews: Review[] }>('reviews loaded');

export const ReviewsStore = createReducer<Record<string, Review[]>>('reviews', {}).on(
  reviewsLoaded,
  (state, { id, reviews }) => ({ ...state, [id]: reviews })
);

const pending = new Map<string, Deferred<void>>();

const getPending = (id: string) => {
  if (!pending.has(id)) {
    pending.set(id, new Deferred<void>());
  }

  return pending.get(id)!;
};

// promise for Suspense, when reviews are loaded after the navigation commit
export const waitForReviews = (id: string) => getPending(id).promise;

export const getReviewsAction = declareAction({
  name: 'get-reviews',
  async fn() {
    const { router } = this.deps;
    const { id } = router.getCurrentRoute().params;

    log(
      `action: getCurrentRoute() = ${router.getCurrentRoute().actualPath}, getLastRoute() = ${
        router.getLastRoute()?.actualPath
      }`
    );

    if (typeof window !== 'undefined') {
      await new Promise((resolve) => setTimeout(resolve, getSettings().delay));
    }

    this.dispatch(reviewsLoaded({ id, reviews: createReviews(id) }));
    mark('action: reviews loaded');
    getPending(id).resolve();
  },
  deps: {
    router: ROUTER_TOKEN,
  },
  conditions: {
    dynamic: true,
  },
});
