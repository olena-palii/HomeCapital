import { useState } from 'react';
import { Button, MessageBox, ToggleGroup } from '../base';
import { SettingsGroup, SettingsRow } from './SettingsGroup';

type WriteAccess = 'off' | 'read' | 'write';

type ReadAccess = 'off' | 'read';

export type ClaudeAccess = {
  rules: WriteAccess;
  formats: WriteAccess;
  records: WriteAccess;
  tables: ReadAccess;
  reports: ReadAccess;
};

export type ClaudeMcpState = { access: ClaudeAccess; config: string; config_file: string };

export type ClaudeMcpProps = {
  state: ClaudeMcpState | null;
  refusal: string | null;
  onChange: (patch: Partial<ClaudeAccess>) => void;
  onCopy: (text: string) => Promise<boolean>;
};

const writeChoices: { value: WriteAccess; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'read', label: 'Read' },
  { value: 'write', label: 'Write' },
];

const readChoices: { value: ReadAccess; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'read', label: 'Read' },
];

const writeRows = [
  { key: 'rules', label: 'Classification Rules' },
  { key: 'formats', label: 'Statement Formats' },
  { key: 'records', label: 'Expenses & Incomes' },
] as const;

const readRows = [
  { key: 'tables', label: 'Other Data Tables' },
  { key: 'reports', label: 'Reports' },
] as const;

export function ClaudeMcpPage({ state, refusal, onChange, onCopy }: ClaudeMcpProps) {
  const [copied, setCopied] = useState<boolean | null>(null);
  if (!state) return refusal ? <MessageBox kind="error">{refusal}</MessageBox> : null;
  const copy = () => void onCopy(state.config).then(setCopied, () => setCopied(false));
  return (
    <>
      <SettingsGroup id="settings-claude-access" title="What Claude may use">
        {writeRows.map(({ key, label }) => (
          <SettingsRow key={key} label={label} halves>
            <ToggleGroup
              type="single"
              label={label}
              value={state.access[key]}
              onChange={(value) => onChange({ [key]: value })}
              options={writeChoices}
            />
          </SettingsRow>
        ))}
        {readRows.map(({ key, label }) => (
          <SettingsRow key={key} label={label} halves>
            <ToggleGroup
              type="single"
              label={label}
              value={state.access[key]}
              onChange={(value) => onChange({ [key]: value })}
              options={readChoices}
            />
          </SettingsRow>
        ))}
      </SettingsGroup>
      {refusal && <MessageBox kind="error">{refusal}</MessageBox>}
      <SettingsGroup id="settings-claude-desktop" title="Add to Claude Desktop">
        <div className="flex flex-col gap-3 px-4 py-3">
          <p className="font-body text-text">
            Add this to <span className="font-numeric text-text">{state.config_file}</span> and restart Claude Desktop.
            Claude reaches your data only while HomeCapital is open. Claude Desktop asks you before each tool Claude
            uses, unless you allowed it always.
          </p>
          <pre className="font-numeric overflow-x-auto rounded-md border border-border bg-surface p-3 text-text">
            {state.config}
          </pre>
          <div className="flex items-center justify-end gap-3">
            {copied === true && <span className="font-body text-text-muted">Copied</span>}
            {copied === false && <span className="font-body text-text-muted">Not copied</span>}
            <Button variant="secondary" onClick={copy}>
              Copy
            </Button>
          </div>
        </div>
      </SettingsGroup>
    </>
  );
}
