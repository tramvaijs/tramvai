import type { Movie } from '../data/movies';

// generated poster, shared between pages with `view-transition-name`
export function Poster({ movie, large = false }: { movie: Movie; large?: boolean }) {
  return (
    <div
      className={`relative flex aspect-[2/3] flex-col justify-end overflow-hidden rounded-xl shadow-lg ${
        large ? 'p-8' : 'p-4'
      }`}
      style={{
        background: `linear-gradient(160deg, hsl(${movie.hue} 70% 60%), hsl(${
          movie.hue + 40
        } 60% 25%))`,
        viewTransitionName: `poster-${movie.id}`,
      }}
    >
      <span
        aria-hidden="true"
        className={`absolute right-4 top-2 font-black text-white/20 ${
          large ? 'text-9xl' : 'text-6xl'
        }`}
      >
        {movie.id}
      </span>
      <span className={`font-bold leading-tight text-white ${large ? 'text-4xl' : 'text-lg'}`}>
        {movie.title}
      </span>
    </div>
  );
}
