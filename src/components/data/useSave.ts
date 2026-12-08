import { useState } from 'react';
import type { SaveErrors } from './form';

/** What a dialog that saves shows while and after it saves. */
export type SaveState = {
  /** True while `onSave` runs: fields and buttons are disabled, X and Esc do nothing. */
  saving: boolean;
  /** Error under each field, until that field changes. */
  fieldErrors: SaveErrors['fields'];
  /** Error of the whole save, shown in a message box. */
  message: string | null;
  /** Runs the save and keeps its errors. */
  save: () => Promise<void>;
  /** Clears the error of a field and of its parts, as soon as it changes. */
  clearError: (field: string) => void;
};

/**
 * The saving state and errors shared by the Add / Edit and Bulk Update dialogs (user-interface.md 4.2, 4.3).
 * @param run - the save; resolves to `null` when saved, and the caller then closes the dialog.
 */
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
        // A save that throws is a failed save: the dialog shows why and works again.
        errors = { fields: {}, message: error instanceof Error ? error.message : String(error) };
      } finally {
        setSaving(false);
      }
      if (!errors) return;
      setFieldErrors(errors.fields);
      setMessage(errors.message);
    },
    // The backend checks the new value on the next save.
    clearError: (field) =>
      setFieldErrors((current) =>
        Object.fromEntries(
          Object.entries(current).map(([key, error]) => [
            key,
            // The errors of the parts of a field go with it: `start_balances.0.date` with `start_balances`.
            key === field || key.startsWith(`${field}.`) ? undefined : error,
          ]),
        ),
      ),
  };
}

/**
 * What a failed save says at the top of a dialog: its message, then the errors of the fields the dialog does not
 * show, which no control can say.
 * @param message - the message of the save without a field.
 * @param fieldErrors - the errors of the save by field.
 * @param shown - the ids of the fields the dialog shows a control of.
 * @returns the text, a line each; `null` when there is nothing to say.
 */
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
