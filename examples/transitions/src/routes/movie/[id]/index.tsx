import type { ComponentType } from 'react';
import { lazy, Suspense } from 'react';
import type { PageComponent } from '@tramvai/react';
import { Link, RouterStore, useRoute } from '@tramvai/module-router';
import { useStoreSelector } from '@tramvai/state';

import { Poster } from '../../../components/Poster';
import { Reviews, Skeleton } from '../../../components/Reviews';
import Similar from '../../../components/Similar';
import { getMovie, movies } from '../../../data/movies';
import { getReviewsAction, ReviewsStore } from '../../../data/reviews';
import { mark } from '../../../lab/metrics';
import { HeavyRender, useLeakWatcher } from '../../../lab/probes';
import { getSettings, useSettings } from '../../../lab/settings';

// lazy component, which is loaded once for every movie, so the next page is suspended
const lazySimilar = new Map<string, ComponentType<{ id: string }>>();

const getLazySimilar = (id: string) => {
  if (!lazySimilar.has(id)) {
    lazySimilar.set(
      id,
      lazy(() => {
        mark('lazy: similar requested');

        return Promise.all([
          // The query gives the lazy copy its own module identity in the bundle.
          import(
            /* webpackChunkName: "transitions-similar" */ '../../../components/Similar?lazy'
          ).then((module) => {
            mark('lazy: similar module ready');
            return module;
          }),
          new Promise((resolve) => setTimeout(resolve, getSettings().delay)),
        ]).then(([module]) => module);
      })
    );
  }

  return lazySimilar.get(id)!;
};

function DirectorCredit({ pageMovieId }: { pageMovieId: string }) {
  const storeMovieId = useStoreSelector(RouterStore, (state) => state.currentRoute?.params.id);
  const storeMovie = storeMovieId ? getMovie(storeMovieId) : undefined;
  const mismatch = storeMovieId !== pageMovieId;

  return (
    <div
      className={`mt-5 self-start rounded-lg border px-4 py-2 ${
        mismatch ? 'border-rose-300 bg-rose-100 text-rose-900' : 'border-gray-200 bg-white'
      }`}
    >
      <p className="text-xs font-medium">Directed by</p>
      <p className="text-lg font-semibold">{storeMovie?.director ?? '—'}</p>
    </div>
  );
}

const MoviePage: PageComponent = () => {
  const route = useRoute();
  const { viewTransition, keyedSuspense, lazyChunk } = useSettings();
  const { id } = route.params;
  const movie = getMovie(id) ?? movies[0];
  const index = movies.indexOf(movie);
  const prev = movies[(index + movies.length - 1) % movies.length];
  const next = movies[(index + 1) % movies.length];
  // without `key` the same boundaries stay visible between movies
  const boundaryKey = keyedSuspense ? id : undefined;
  const SimilarBlock = lazyChunk ? getLazySimilar(id) : Similar;

  useLeakWatcher(route.actualPath);

  return (
    <article className="container mx-auto max-w-screen-lg px-6 py-10 lg:px-0">
      <HeavyRender />
      <Link url="/home/" viewTransition={viewTransition} className="text-sm text-gray-500">
        ← All movies
      </Link>

      <div className="movie-details mt-6 grid gap-10 md:grid-cols-[280px_1fr]">
        <Poster movie={movie} large />
        <div className="flex flex-col">
          <p className="text-sm uppercase tracking-wide text-rose-600">
            {movie.year} · {movie.genre}
          </p>
          <h1 className="mt-2 text-5xl font-bold tracking-tight">{movie.title}</h1>
          <p className="mt-4 text-lg text-gray-600">{movie.description}</p>
          <DirectorCredit pageMovieId={id} />

          <div className="mt-auto flex flex-wrap gap-3 pt-8">
            <Link
              url={`/movie/${prev.id}/`}
              viewTransition={viewTransition}
              viewTransitionTypes={['backwards']}
              aria-label="Previous movie"
              className="rounded-full bg-gray-100 px-5 py-3 hover:bg-gray-200"
            >
              ←
            </Link>
            <Link
              url={`/movie/${next.id}/`}
              viewTransition={viewTransition}
              viewTransitionTypes={['forwards']}
              aria-label="Next movie"
              className="rounded-full bg-gray-100 px-5 py-3 hover:bg-gray-200"
            >
              →
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <section>
          <h2 className="mb-4 text-xl font-bold">Reviews</h2>
          <Suspense key={boundaryKey} fallback={<Skeleton />}>
            <Reviews id={id} />
          </Suspense>
        </section>
        <section>
          <h2 className="mb-4 text-xl font-bold">More like this</h2>
          <Suspense key={boundaryKey} fallback={<Skeleton rows={1} />}>
            <SimilarBlock id={id} />
          </Suspense>
        </section>
      </div>
    </article>
  );
};

MoviePage.reducers = [ReviewsStore];
MoviePage.actions = [getReviewsAction];

export default MoviePage;
