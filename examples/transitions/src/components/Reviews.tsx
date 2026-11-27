import { useLayoutEffect } from 'react';
import { useStoreSelector } from '@tramvai/state';

import { ReviewsStore, waitForReviews } from '../data/reviews';
import { mark } from '../lab/metrics';

export function Reviews({ id }: { id: string }) {
  const reviews = useStoreSelector(ReviewsStore, (state) => state[id]);

  useLayoutEffect(() => {
    mark('content: reviews');
  }, [id]);

  if (!reviews) {
    // with `after` actions mode reviews are loaded after the navigation commit
    throw waitForReviews(id);
  }

  return (
    <ul className="space-y-3">
      {reviews.map((review, index) => (
        <li key={index} className="rounded-lg bg-white p-4 shadow-sm">
          <div className="flex justify-between text-sm">
            <span className="font-semibold">{review.author}</span>
            <span className="text-amber-500">{'★'.repeat(review.rating)}</span>
          </div>
          <p className="mt-1 text-gray-600">{review.text}</p>
        </li>
      ))}
    </ul>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-lg bg-gray-200" />
      ))}
    </div>
  );
}
