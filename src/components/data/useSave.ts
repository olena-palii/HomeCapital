import { useState } from 'react';
import type { SaveErrors } from './form';

export type SaveState = {
  saving: boolean;
  fieldErrors: SaveErrors['fields'];
  message: string | null;
  save: () => Promise<void>;
  clearError: (field: string) => void;
};

function failedSaveOf(thrown: unknown): SaveErrors {
  return { fields: {}, message: thrown instanceof Error ? thrown.message : String(thrown) };
}

function isFieldOrItsPart(key: string, field: string): boolean {
  return key === field || key.startsWith(`${field}.`);
}

export function useSave(run: () => Promise<SaveErrors | null>): SaveState {
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<SaveErrors['fields']>({});
  const [message, setMessage] = useState<string | null>(null);
  return {
    saving,
    fieldErrors,
    message,
    save: async () => {
      setSaving(true);
      let errors: SaveErrors | null;
      try {
        errors = await run();
      } catch (error) {
        errors = failedSaveOf(error);
      } finally {
        setSaving(false);
      }
      if (!errors) return;
      setFieldErrors(errors.fields);
      setMessage(errors.message);
    },
    clearError: (field) =>
      setFieldErrors((current) =>
        Object.fromEntries(
          Object.entries(current).map(([key, error]) => [key, isFieldOrItsPart(key, field) ? undefined : error]),
        ),
      ),
  };
}

export function topMessage(
  message: string | null,
  fieldErrors: SaveErrors['fields'],
  shown: readonly string[],
): string | null {
  const unseen = Object.entries(fieldErrors).flatMap(([field, error]) =>
    error && !shown.includes(field) ? [error] : [],
  );
  const lines = [...(message ? [message] : []), ...new Set(unseen)];
  return lines.length > 0 ? lines.join('\n') : null;
}
