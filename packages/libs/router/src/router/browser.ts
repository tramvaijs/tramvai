import { Deferred } from '@tramvai/core';
import type { Options } from './abstract';
import { ClientRouter } from './client';
import type { HookName, Navigation } from '../types';
import { logger } from '../logger';
import { RouteTree } from '../tree/tree';
import { NAVIGATION_TYPE } from './constants';

const DELAY_CHECK_INTERVAL = 50;
const APPLIED_VIEW_TRANSITIONS_KEY = '_t_view_transitions_v3';

type NavigationTypeKeys = keyof typeof NAVIGATION_TYPE;
type NavigationType = (typeof NAVIGATION_TYPE)[NavigationTypeKeys];

export class Router extends ClientRouter {
  protected delayedNavigation: Navigation;
  protected delayedPromise: Promise<void>;
  protected delayedResolve: () => void;
  protected delayedReject: (error: Error) => void;

  // Store applied view transitions, so we can apply them on back navigations
  private appliedViewTransitions: Map<
    number,
    {
      from: string;
      to: string;
      viewTransitionTypes?: string[];
    }
  >;

  constructor(options: Options) {
    super(options);
    this.tree = new RouteTree(options.routes);

    this.history.setTree(this.tree);

    if (this.viewTransitionsEnabled) {
      this.restoreAppliedViewTransitions();

      window.addEventListener('pagehide', () => {
        this.saveAppliedViewTransitions();
      });
    }
  }

  async rehydrate(navigation: Navigation) {
    return this.resolveIfDelayFound(super.rehydrate(navigation));
  }

  async start() {
    await super.start();

    if (this.delayedNavigation) {
      const { delayedNavigation } = this;

      this.delayedNavigation = null;

      return this.flattenDelayedNavigation(delayedNavigation);
    }
  }

  // eslint-disable-next-line max-statements
  protected async run(navigation: Navigation) {
    // if navigation was cancelled before, do not run it
    if (navigation.skipped) {
      logger.debug({
        event: 'run.cancel',
        navigation,
      });

      return;
    }

    const to =
      (navigation.to.redirect !== undefined
        ? this.resolve(navigation.to.redirect)?.actualPath
        : navigation.to?.actualPath) ?? '';
    const from = navigation.from?.actualPath ?? '';

    if (this.viewTransitionsEnabled) {
      const prevTransitionByIndex = this.getPrevTransition(navigation, to);
      const previousViewTransition = prevTransitionByIndex
        ? {
            viewTransition: true,
            viewTransitionTypes:
              prevTransitionByIndex && prevTransitionByIndex?.viewTransitionTypes,
          }
        : {
            viewTransition: false,
          };

      const viewTransition = this.internalHooks['router:resolve-view-transition'].call({
        navigation,
        from,
        to,
        previousViewTransition,
      });

      logger.debug({
        event: 'view-transition.resolved',
        navigation,
        viewTransition,
        previousViewTransition,
      });

      if (viewTransition) {
        navigation.viewTransition = viewTransition.viewTransition;
        navigation.viewTransitionTypes = viewTransition.viewTransitionTypes;
      }

      const historyState = this.history.getCurrentState();

      // sync applied view transitions
      if (!navigation.history && historyState) {
        if (navigation.viewTransition) {
          // add transition except history navigations with VT enabled
          this.appliedViewTransitions.set(historyState.index, {
            from,
            to,
            viewTransitionTypes: navigation.viewTransitionTypes,
          });
          // if we have forward navigation without VT enabled and stored val for this index
        } else if (this.appliedViewTransitions.has(historyState.index)) {
          this.appliedViewTransitions.delete(historyState.index);
        }
      }
    }

    // if router is not started yet delay current navigation without blocking promise resolving
    if (!this.started) {
      this.delayNavigation(navigation);
      return;
    }
    // if we have already running navigation delay current one and call it later
    if (this.currentNavigation) {
      return this.delayNavigation(navigation);
    }

    // ignore previous navigations that were put in delayedNavigation as we have more fresh navigation to execute
    if (this.delayedNavigation) {
      logger.info({
        event: 'delay-navigation-drop',
        delayedNavigation: this.delayedNavigation,
        navigation,
      });

      this.delayedNavigation = null;
    }

    return this.flattenDelayedNavigation(navigation);
  }

  protected delayNavigation(navigation: Navigation) {
    this.delayedNavigation = navigation;

    logger.info({
      event: 'delay-navigation',
      navigation,
    });

    if (this.delayedPromise) {
      return this.delayedPromise;
    }

    // resolve promise only after latest navigation has been executed
    this.delayedPromise = new Promise((resolve, reject) => {
      this.delayedResolve = resolve;
      this.delayedReject = reject;
    });

    return this.delayedPromise;
  }

  protected async commitNavigation(navigation: Navigation) {
    // if we have parallel navigation do not update current url, as it outdated anyway
    if (navigation.skipped) {
      logger.debug({
        event: 'delay-ignore-commit',
        navigation,
      });

      return;
    }

    if (!navigation.viewTransition || typeof document.startViewTransition !== 'function') {
      return super.commitNavigation(navigation);
    }

    // leaving page should be rendered with view transition state synchronously, before the snapshot
    this.internalHooks['router:view-transition-start'].call(navigation);

    const commit = new Deferred<void>();

    // commit inside the update callback, when the old page snapshot is already captured,
    // so router state, url and DOM are changed at the same time
    const update = () => {
      // navigation can be cancelled while waiting for the snapshot
      if (navigation.skipped) {
        transition.skipTransition();
        commit.resolve();
        return;
      }

      try {
        super.commitNavigation(navigation);
        commit.resolve();
      } catch (error) {
        commit.reject(error);
        return;
      }

      // next page should be rendered synchronously, after all `change` hooks,
      // so the new snapshot is captured right after the update callback
      try {
        this.internalHooks['router:view-transition-update'].call(navigation);
      } catch (error) {
        logger.warn({
          event: 'view-transition.update-error',
          error,
          navigation,
        });
      }
    };

    const transition: ViewTransition =
      window.ViewTransition && 'types' in window.ViewTransition.prototype
        ? document.startViewTransition({ update, types: navigation.viewTransitionTypes })
        : document.startViewTransition(update);

    // rejected when transition is skipped or aborted, it is expected
    transition.ready.catch(() => {});
    transition.finished
      .catch(() => {})
      .then(() => {
        this.internalHooks['router:view-transition-end'].call(navigation);
      });

    await commit.promise;
  }

  protected async runGuards(navigation: Navigation) {
    // drop checking guards if we have delayed navigation
    if (navigation.skipped) {
      logger.debug({
        event: 'delay-ignore-guards',
        navigation,
      });
      return;
    }

    return super.runGuards(navigation);
  }

  protected async runHooks(hookName: HookName, navigation: Navigation) {
    // drop hook calls if we have an other navigation delayed
    // except only for case when current navigation already happened
    // and we should synchronize this update with app
    // (in case app has some logic for currently showing url on afterNavigate or afterRouteUpdate)
    if (navigation.skipped && this.lastNavigation !== navigation) {
      logger.debug({
        event: 'delay-ignore-hooks',
        navigation,
      });

      return;
    }

    try {
      await super.runHooks(hookName, navigation);
    } catch (error) {
      return this.notfound(navigation);
    }
  }

  private async resolveIfDelayFound(task: Promise<any>) {
    let delayResolve: Function;
    const timer = setInterval(() => {
      if (this.delayedNavigation) {
        if (
          this.delayedNavigation.type === 'navigate' ||
          this.delayedNavigation.type === this.currentNavigation?.type
        ) {
          logger.info({
            event: 'delay-navigation-found',
            navigation: this.delayedNavigation,
          });

          // set cancelled flag
          if (this.currentNavigation) {
            this.currentNavigation.skipped = true;
            this.currentNavigation = null;
          }

          // resolve current navigation to start new navigation asap
          delayResolve();
        } else {
          // updateCurrentRoute should happen only after currentNavigation, so resolve it first to prevent dead-lock
          this.delayedResolve();
        }
      }
    }, DELAY_CHECK_INTERVAL);

    await Promise.race([
      task,
      new Promise((resolve) => {
        delayResolve = resolve;
      }),
    ]);

    clearInterval(timer);
    delayResolve();
  }

  private async flattenDelayedNavigation(navigation: Navigation) {
    return this._flatten(navigation)
      .then(
        () => {
          this.delayedResolve?.();
        },
        (err) => {
          this.delayedReject?.(err);
        }
      )
      .finally(() => {
        this.delayedPromise = null;
        this.delayedResolve = null;
        this.delayedReject = null;
      });
  }

  private getNavigationType(navigation: Navigation): NavigationType {
    // if it is back navigation
    if (navigation.history && navigation.isBack) {
      return NAVIGATION_TYPE.BACK;
    }

    return NAVIGATION_TYPE.FORWARD;
  }

  private shouldApplyViewTransition(navigation: Navigation, to: string) {
    const historyState = this.history.getCurrentState();

    if (!historyState) {
      logger.debug({
        event: 'view-transition.not-applied',
        message:
          'View Transition not applied because there is no history state, probably it is the first navigation in app',
        navigation,
      });
      return false;
    }

    const prevTransitionByIndex = this.getPrevTransition(navigation, to);

    // handle back navigation when prev navigation was with VT enabled
    if (navigation.history && navigation.isBack && !!prevTransitionByIndex) {
      logger.debug({
        event: 'view-transition.should-apply',
        message:
          'View Transition should be applied for browser back navigation with VT enabled on previous navigation',
        navigation,
      });
      return true;
    }

    if (navigation.viewTransition) {
      logger.debug({
        event: 'view-transition.should-apply',
        message: 'View Transition should be applied because it is present on navigation parameters',
        navigation,
      });
      return true;
    }

    // handle forward navigation
    if (navigation.history && !navigation.isBack) {
      // returns true if prev navigation was with VT enabled
      const result = !!prevTransitionByIndex;

      if (result) {
        logger.debug({
          event: 'view-transition.should-apply',
          message:
            'View Transition should be applied for browser forward navigation because previous navigation was with VT enabled',
          navigation,
        });
      } else {
        logger.debug({
          event: 'view-transition.not-applied',
          message:
            'View Transition not applied for browser forward navigation because previous navigation was without VT',
          navigation,
        });
      }

      return result;
    }

    logger.debug({
      event: 'view-transition.not-applied',
      navigation,
    });

    return false;
  }

  private getPrevTransition(navigation: Navigation, target: string) {
    const historyState = this.history.getCurrentState();
    if (!historyState) {
      return false;
    }
    const isBrowserBackNavigation = navigation.history && navigation.isBack;
    const historyIndex = historyState.index;
    const index = isBrowserBackNavigation ? historyIndex : historyIndex - 1;
    const result = this.appliedViewTransitions.get(index);

    if (result) {
      // can't be sure, but this check looks like replace state protection,
      // when we save a different route on the same index
      return result && (isBrowserBackNavigation ? result.from === target : result.to === target)
        ? result
        : false;
    }
    return false;
  }

  private restoreAppliedViewTransitions() {
    try {
      const valueFromStorage = sessionStorage.getItem(APPLIED_VIEW_TRANSITIONS_KEY);

      if (valueFromStorage !== null) {
        const parsedValue = JSON.parse(valueFromStorage);

        this.appliedViewTransitions = new Map(
          Object.entries(parsedValue).map(([key, value]) => [
            Number.parseInt(key, 10),
            value as { from: string; to: string },
          ])
        );

        return;
      }

      this.appliedViewTransitions = new Map();
    } catch (error) {
      this.appliedViewTransitions = new Map();
    }
  }

  private saveAppliedViewTransitions() {
    if (this.appliedViewTransitions.size > 0) {
      try {
        const valueToSave = {};

        for (const [key, value] of this.appliedViewTransitions) {
          valueToSave[key] = value;
        }

        sessionStorage.setItem(APPLIED_VIEW_TRANSITIONS_KEY, JSON.stringify(valueToSave));
      } catch (error) {}
    }
  }

  cancel(navigation?: Navigation) {
    let result: Navigation | void;

    logger.debug({
      event: 'cancel',
      navigation: navigation ?? this.currentNavigation,
    });

    if (navigation) {
      navigation.skipped = true;
      result = navigation;
    }

    if (this.currentNavigation && (!navigation || navigation === this.currentNavigation)) {
      result = this.currentNavigation;

      this.currentNavigation.skipped = true;
      this.currentNavigation = null;
    }

    return result;
  }

  private async _flatten(nav: Navigation) {
    await this.resolveIfDelayFound(super.run(nav));

    // if new navigation has been called while this navigation lasts
    // call new navigation execution
    if (this.delayedNavigation) {
      const { delayedNavigation } = this;

      logger.info({
        event: 'delay-navigation-run',
        navigation: delayedNavigation,
      });

      this.delayedNavigation = null;

      return this._flatten(delayedNavigation);
    }
  }

  _resolveViewTransition({
    navigation,
    from,
    to,
  }: {
    navigation: Navigation;
    from: string;
    to: string;
  }) {
    if (!this.viewTransitionsEnabled) {
      return null;
    }
    if (to === from) {
      logger.debug({
        event: 'view-transition.disabled',
        message: 'View Transition is disabled for same route navigation',
        navigation,
      });
      return null;
    }
    if (navigation.hasUAVisualTransition) {
      logger.debug({
        event: 'view-transition.disabled',
        message: 'View Transition is disabled because another View Transition is already running',
        navigation,
      });
      return null;
    }

    const result: {
      viewTransition?: boolean;
      viewTransitionTypes?: string[];
    } = {};

    result.viewTransition = this.shouldApplyViewTransition(navigation, to);

    const hasNavigationType =
      !!navigation.viewTransitionTypes &&
      navigation.viewTransitionTypes.some((type) =>
        Object.values(NAVIGATION_TYPE).includes(type as NavigationType)
      );

    // add a navigation type only if it has not been provided
    if (result.viewTransition && !hasNavigationType) {
      const navigationType = this.getNavigationType(navigation);
      // add a navigation type to transition types
      result.viewTransitionTypes = navigation.viewTransitionTypes
        ? [...(navigation.viewTransitionTypes ?? []), navigationType]
        : [navigationType];
    }

    return result;
  }
}
