import { useState } from 'react';
import { ChartColumn, Database, Monitor, Moon, Sun } from 'lucide-react';
import { Checkbox, MenuItem, Switch, Tabs, ToggleGroup } from '../../components/base';
import type { CheckedState } from '../../components/base';
import { Example, Section } from '../chrome';

type Line = 'total' | 'mandatory' | 'regular';

const lines = [
  { value: 'total' as const, label: 'Total' },
  { value: 'mandatory' as const, label: 'Mandatory' },
  { value: 'regular' as const, label: 'Regular' },
];

type Mode = 'system' | 'light' | 'dark';

const modes = [
  { value: 'system' as const, label: 'System', icon: Monitor },
  { value: 'light' as const, label: 'Light', icon: Sun },
  { value: 'dark' as const, label: 'Dark', icon: Moon },
];

/** Checkboxes, switches, toggle button groups, and tabs. */
export function SelectionControlsPage() {
  const [mandatory, setMandatory] = useState(false);
  const [partial, setPartial] = useState<CheckedState>('indeterminate');
  const [defaultOn, setDefaultOn] = useState(true);
  const [defaultOff, setDefaultOff] = useState(false);
  const [line, setLine] = useState<Line>('total');
  const [shown, setShown] = useState<Line[]>(['total', 'regular']);
  const [field, setField] = useState<Line>('mandatory');
  const [mode, setMode] = useState<Mode>('system');
  const [menuTab, setMenuTab] = useState<'data' | 'reports'>('data');

  return (
    <div className="flex flex-col gap-8">
      <Section title="Checkboxes">
        <Checkbox checked={mandatory} onChange={setMandatory} label="Mandatory" />
        <Checkbox checked={partial} onChange={setPartial} label="Partly selected" />
        <Checkbox checked disabled onChange={() => {}} label="Disabled" />
      </Section>

      <Section title="Switches">
        <Switch checked={defaultOn} onChange={setDefaultOn} label="Default currency" />
        <Switch checked={defaultOff} onChange={setDefaultOff} label="Inactive" />
        <Switch
          checked
          disabled
          onChange={() => {}}
          label="Disabled on"
          tooltip="At least one default currency is required"
        />
        <Switch checked={false} disabled onChange={() => {}} label="Disabled off" />
      </Section>

      <Section title="Toggle groups" className="items-start gap-8">
        <Example title="Single choice">
          <ToggleGroup type="single" value={line} onChange={setLine} options={lines} />
        </Example>
        <Example title="Multiple choice">
          <ToggleGroup type="multiple" value={shown} onChange={setShown} options={lines} />
        </Example>
        <Example title="As a form field: with a label, required">
          <ToggleGroup type="single" label="Line" required value={field} onChange={setField} options={lines} />
        </Example>
        <Example title="Icons only: the label of a button is its name and its tooltip">
          <ToggleGroup type="single" iconOnly value={mode} onChange={setMode} options={modes} />
        </Example>
        <Example title="Stretched: the whole width, in equal parts">
          <div className="w-96">
            <ToggleGroup type="single" stretch label="Line" value={field} onChange={setField} options={lines} />
          </div>
        </Example>
      </Section>

      <Section title="Tabs">
        <Tabs
          label="Menu"
          value={menuTab}
          onChange={setMenuTab}
          tabs={[
            { value: 'data', label: 'Data', icon: Database },
            { value: 'reports', label: 'Reports', icon: ChartColumn },
          ]}
          className="w-56 bg-surface-muted"
        >
          <p className="font-body p-4 text-text">{menuTab === 'data' ? 'Data menu' : 'Reports menu'}</p>
        </Tabs>
      </Section>

      <Section title="Menu items">
        <Example title="The item of the page shown is highlighted">
          <ul className="w-56 bg-surface-muted py-2">
            <li>
              <MenuItem icon={Database} label="Data" current={menuTab === 'data'} onClick={() => setMenuTab('data')} />
            </li>
            <li>
              <MenuItem
                icon={ChartColumn}
                label="Reports"
                current={menuTab === 'reports'}
                onClick={() => setMenuTab('reports')}
              />
            </li>
          </ul>
        </Example>
      </Section>
    </div>
  );
}
