import { Link } from '@tramvai/module-router';

import { RouteProbe } from '../lab/probes';
import { useSettings } from '../lab/settings';

export default function Header() {
  const { viewTransition } = useSettings();

  return (
    <nav className="site-header border-b border-white/10 bg-gray-950 text-white">
      <RouteProbe />
      <div className="container mx-auto flex max-w-screen-lg items-center px-6 py-5 lg:px-0">
        <Link url="/home/" viewTransition={viewTransition} className="text-xl font-bold">
          🚋 Tram Cinema
        </Link>
      </div>
    </nav>
  );
}
