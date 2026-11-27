import type { AbstractRouter, RouterState } from '@tinkoff/router';
import { Provider } from '@tinkoff/router';

export const provideRouter = ({
  router,
  enableReactTransitions,
}: {
  router: AbstractRouter;
  enableReactTransitions?: boolean;
}) => {
  const serverState: RouterState = {
    route: router.getCurrentRoute(),
    url: router.getCurrentUrl(),
  };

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
