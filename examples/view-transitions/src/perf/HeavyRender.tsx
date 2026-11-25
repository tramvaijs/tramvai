import { heavyRenderTime } from './marks';

const CHUNKS = 50;

const block = (ms: number) => {
  const end = performance.now() + ms;

  while (performance.now() < end) {
    // blocking work
  }
};

// every chunk is a separate component, so React can yield between them in a transition
const Chunk = () => {
  block(heavyRenderTime / CHUNKS);

  return null;
};

// emulates expensive page render, enabled with `?heavy=200` query parameter
export function HeavyRender() {
  if (!heavyRenderTime || typeof window === 'undefined') {
    return null;
  }

  return (
    <>
      {Array.from({ length: CHUNKS }, (_, index) => (
        <Chunk key={index} />
      ))}
    </>
  );
}
