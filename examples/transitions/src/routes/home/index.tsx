import type { PageComponent } from '@tramvai/react';
import { Link, useRoute } from '@tramvai/module-router';

import { Poster } from '../../components/Poster';
import { movies } from '../../data/movies';
import { useLeakWatcher } from '../../lab/probes';
import { useSettings } from '../../lab/settings';

const Home: PageComponent = () => {
  const { viewTransition } = useSettings();

  useLeakWatcher(useRoute().actualPath);

  return (
    <section className="container mx-auto max-w-screen-lg px-6 py-10 lg:px-0">
      <h1 className="mb-8 text-4xl font-bold tracking-tight">Now showing</h1>
      <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4">
        {movies.map((movie) => (
          <li key={movie.id}>
            <Link
              url={`/movie/${movie.id}/`}
              viewTransition={viewTransition}
              className="group block"
            >
              <div className="transition group-hover:-translate-y-1">
                <Poster movie={movie} />
              </div>
              <p className="mt-3 font-semibold">{movie.title}</p>
              <p className="text-sm text-gray-500">
                {movie.year} · {movie.genre}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default Home;
