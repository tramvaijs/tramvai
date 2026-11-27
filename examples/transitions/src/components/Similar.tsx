import { useLayoutEffect } from 'react';
import { Link } from '@tramvai/module-router';

import { movies } from '../data/movies';
import { mark } from '../lab/metrics';
import { useSettings } from '../lab/settings';

export default function Similar({ id }: { id: string }) {
  const { viewTransition } = useSettings();
  const similar = movies
    .filter((movie) => movie.id !== id)
    .slice(Number(id) % 4, (Number(id) % 4) + 3);

  useLayoutEffect(() => {
    mark('content: similar');
  }, [id]);

  return (
    <ul className="grid grid-cols-3 gap-4">
      {similar.map((movie) => (
        <li key={movie.id}>
          <Link
            url={`/movie/${movie.id}/`}
            viewTransition={viewTransition}
            className="block rounded-lg p-4 text-white transition hover:opacity-90"
            style={{ background: `hsl(${movie.hue} 55% 40%)` }}
          >
            <span className="font-semibold">{movie.title}</span>
            <span className="block text-xs text-white/70">
              {movie.year} · {movie.genre}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
