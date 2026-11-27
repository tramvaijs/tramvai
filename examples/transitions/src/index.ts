import { createApp, provide } from '@tramvai/core';
import { CommonModule } from '@tramvai/module-common';
import {
  SpaRouterModule,
  ROUTER_PLUGIN,
  ROUTER_SPA_ACTIONS_RUN_MODE_TOKEN,
  ROUTER_VIEW_TRANSITIONS_ENABLED,
  ROUTER_REACT_TRANSITIONS_ENABLED,
} from '@tramvai/module-router';
import {
  DEFAULT_FOOTER_COMPONENT,
  DEFAULT_HEADER_COMPONENT,
  LAYOUT_OPTIONS,
  RenderModule,
} from '@tramvai/module-render';
import { ServerModule } from '@tramvai/module-server';
import {
  AUTOSCROLL_BEHAVIOR_MODE_TOKEN,
  ScrollRestorationModule,
} from '@tramvai/module-autoscroll';

import Header from './components/Header';
import Footer from './components/Footer';
import { LabPanel } from './lab/LabPanel';
import { labRouterPlugin } from './lab/metrics';
import { initialSettings } from './lab/settings';

import './index.global.css';

createApp({
  name: 'transitions',
  modules: [
    CommonModule,
    SpaRouterModule.forRoot([{ path: '/', name: 'root', redirect: '/home/' }]),
    RenderModule,
    ServerModule,
    ScrollRestorationModule,
  ],
  providers: [
    provide({
      provide: ROUTER_VIEW_TRANSITIONS_ENABLED,
      useValue: true,
    }),
    provide({
      provide: ROUTER_REACT_TRANSITIONS_ENABLED,
      useValue: initialSettings.reactTransitions,
    }),
    provide({
      provide: ROUTER_SPA_ACTIONS_RUN_MODE_TOKEN,
      useValue: initialSettings.actionsMode,
    }),
    provide({
      provide: ROUTER_PLUGIN,
      useValue: labRouterPlugin,
    }),
    provide({
      provide: AUTOSCROLL_BEHAVIOR_MODE_TOKEN,
      useValue: 'instant',
    }),
    // outside of the header, because elements with `view-transition-name` create a stacking context
    provide({
      provide: LAYOUT_OPTIONS,
      multi: true,
      useValue: {
        components: {
          labPanel: LabPanel,
        },
      },
    }),
    provide({
      provide: DEFAULT_HEADER_COMPONENT,
      useValue: Header,
    }),
    provide({
      provide: DEFAULT_FOOTER_COMPONENT,
      useValue: Footer,
    }),
  ],
});
