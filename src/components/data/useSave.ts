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
  /** Clears the error of a field, as soon as it changes. */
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
    clearError: (field) => setFieldErrors((current) => ({ ...current, [field]: undefined })),
  };
}
