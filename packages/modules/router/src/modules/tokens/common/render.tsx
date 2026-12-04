import type { AbstractRouter, RouterState } from '@tinkoff/router';
import { Provider } from '@tinkoff/router';
import { optional } from '@tramvai/core';
import type { DI_TOKEN, ExtractDependencyType } from '@tramvai/core';
import { ROUTER_REACT_TRANSITIONS_ENABLED } from '../../tokens';

const reactTransitionsToken = optional(ROUTER_REACT_TRANSITIONS_ENABLED);

export const provideRouter = ({
  router,
  di,
}: {
  router: AbstractRouter;
  di: ExtractDependencyType<typeof DI_TOKEN>;
}) => {
  const serverState: RouterState = {
    route: router.getCurrentRoute(),
    url: router.getCurrentUrl(),
  };

  const enableReactTransitions = () => di.get(reactTransitionsToken) ?? undefined;

  return (render) => {
    return (
      <Provider
        router={router}
        serverState={serverState}
        enableReactTransitions={enableReactTransitions}
      >
        {render}
      </Provider>
    );
  };
};
