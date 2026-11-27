import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { useMetrics } from './metrics';
import type { Settings } from './settings';
import { initialSettings, updateSettings, useSettings } from './settings';

const round = (value: number) => Math.round(value);
const sum = (values: number[]) => values.reduce((acc, value) => acc + value, 0);

function Toggle({ name, label, hint }: { name: keyof Settings; label: string; hint?: string }) {
  const settings = useSettings();

  return (
    <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
      <span>
        {label}
        {hint && <span className="block text-xs text-gray-400">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="h-4 w-4 accent-rose-600"
        checked={settings[name] as boolean}
        onChange={(event) => updateSettings({ [name]: event.target.checked })}
      />
    </label>
  );
}

function Options<T extends string | number>({
  label,
  value,
  options,
  onChange,
  format = String,
}: {
  label: ReactNode;
  value: T;
  options: T[];
  onChange: (value: T) => void;
  format?: (value: T) => string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span>{label}</span>
      <div className="flex rounded-md bg-gray-100 p-0.5 text-xs">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === value}
            onClick={() => onChange(option)}
            className={`rounded px-2 py-1 ${
              option === value ? 'bg-white shadow font-semibold' : 'text-gray-500'
            }`}
          >
            {format(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-gray-100 px-4 py-3">
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">{title}</h3>
      {children}
    </section>
  );
}

function Metric({
  label,
  value,
  hint,
  warn,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  warn?: boolean;
}) {
  return (
    <div className="flex justify-between gap-2 py-0.5">
      <span className="text-gray-500">
        {label}
        {hint && (
          <abbr title={hint} className="ml-1 cursor-help text-xs text-gray-500 no-underline">
            ⓘ
          </abbr>
        )}
      </span>
      <span className={`shrink-0 font-mono ${warn ? 'text-rose-600 font-semibold' : ''}`}>
        {value}
      </span>
    </div>
  );
}

export function LabPanel() {
  const settings = useSettings();
  const metrics = useMetrics();

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--lab-vt-duration',
      `${settings.animationDuration}ms`
    );
  }, [settings.animationDuration]);

  if (!settings.panelOpen) {
    return (
      <button
        type="button"
        onClick={() => updateSettings({ panelOpen: true })}
        className="lab-panel fixed bottom-4 right-4 z-50 rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white shadow-xl"
      >
        Transitions lab
      </button>
    );
  }

  const start = metrics.marks[0]?.time ?? 0;
  const at = (name: string) => metrics.marks.find((item) => item.name === name)?.time;
  const between = (from: string, to: string) => {
    const a = at(from);
    const b = at(to);

    return a !== undefined && b !== undefined ? `${round(b - a)}ms` : '–';
  };
  const first = metrics.marks[0]?.name;
  const reloadRequired =
    settings.reactTransitions !== initialSettings.reactTransitions ||
    settings.actionsMode !== initialSettings.actionsMode;

  return (
    <aside className="lab-panel fixed bottom-4 right-4 z-50 flex max-h-[85vh] w-80 flex-col overflow-hidden rounded-xl bg-white text-sm text-gray-900 shadow-2xl ring-1 ring-black/5">
      <header className="flex items-center justify-between px-4 py-3">
        <span className="font-bold">Transitions lab</span>
        <button
          type="button"
          onClick={() => updateSettings({ panelOpen: false })}
          className="text-gray-400 hover:text-gray-900"
        >
          ✕
        </button>
      </header>

      <div className="overflow-y-auto">
        <Section title="Navigation">
          <Toggle name="viewTransition" label="View transition" />
          {settings.viewTransition && (
            <Options
              label="VT animation"
              value={settings.animationDuration}
              options={[400, 1000, 2000]}
              format={(value) => (value < 1000 ? `${value}ms` : `${value / 1000}s`)}
              onChange={(animationDuration) => updateSettings({ animationDuration })}
            />
          )}
          <Toggle name="reactTransitions" label="React transitions" />
          <Options
            label="Actions"
            value={settings.actionsMode}
            options={['before', 'after']}
            onChange={(actionsMode) => updateSettings({ actionsMode })}
          />
          {reloadRequired && (
            <button
              type="button"
              className="text-xs text-rose-600 underline"
              onClick={() => window.location.reload()}
            >
              Reload to apply navigation settings
            </button>
          )}
        </Section>

        <Section title="Movie page">
          <Toggle name="keyedSuspense" label="Keyed Suspense" hint="new boundaries on every page" />
          <Toggle name="lazyChunk" label="Lazy chunk" hint="“More like this” from a new chunk" />
          <Options
            label="Data delay"
            value={settings.delay}
            options={[300, 1000, 3000]}
            format={(value) => `${value}ms`}
            onChange={(delay) => updateSettings({ delay })}
          />
          <Options
            label="Heavy render"
            value={settings.heavyRender}
            options={[0, 100, 300]}
            format={(value) => `${value}ms`}
            onChange={(heavyRender) => updateSettings({ heavyRender })}
          />
        </Section>

        <Section title="Last navigation">
          <Metric
            label="Time to React commit"
            value={between(first, 'react: commit')}
            hint="Time from the first timeline event to the React commit for the new route."
          />
          <Metric
            label="Router-to-React delay"
            value={between('router: commit', 'react: commit')}
            hint="Time from the router change hook to the React commit for the new route."
          />
          <Metric
            label="VT update callback"
            value={between('vt: update callback', 'vt: update callback done')}
            hint="Time spent waiting for the View Transition update callback to complete. The animation follows this callback."
          />
          <Metric
            label="Time to reviews"
            value={between(first, 'content: reviews')}
            hint="Time from the first timeline event to the commit of the reviews content."
          />
          <Metric
            label="Long tasks"
            value={`${metrics.longTasks.length} / ${round(sum(metrics.longTasks))}ms`}
            hint="Count and total duration of long main-thread tasks recorded since the timeline started."
          />
          <Metric
            label="Slowest interaction"
            value={
              metrics.interactions.length ? `${round(Math.max(...metrics.interactions))}ms` : '–'
            }
            hint="Longest interaction event duration reported by the browser since the timeline started."
          />
          <Metric
            label="RouterStore mismatches"
            value={metrics.storeDesync}
            hint="Render attempts where RouterStore and useRoute() had different paths. Includes attempts React may discard."
            warn={metrics.storeDesync > 0}
          />
          <Metric
            label="getLastRoute() mismatches"
            value={metrics.lastRouteDesync}
            hint="Render attempts where getLastRoute() and useRoute() had different paths. Includes attempts React may discard."
            warn={metrics.lastRouteDesync > 0}
          />
          <Metric
            label="Old page reads new route"
            value={between(first, 'leak: old page sees next route')}
            hint="First time the old page’s timer observed a different route through getLastRoute(), measured from the start of the timeline."
            warn={at('leak: old page sees next route') !== undefined}
          />
        </Section>

        <Section title="Timeline">
          <ol className="font-mono text-xs">
            {metrics.marks.map(({ name, time }, index) => (
              <li
                key={index}
                className={`flex justify-between py-0.5 ${
                  name.startsWith('leak') ? 'text-rose-600' : ''
                }`}
              >
                <span>{name}</span>
                <span className="shrink-0 text-gray-400">+{round(time - start)} ms</span>
              </li>
            ))}
          </ol>
        </Section>

        {metrics.log.length > 0 && (
          <Section title="Log">
            <ul className="font-mono text-xs text-gray-600">
              {metrics.log.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </aside>
  );
}
