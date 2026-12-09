import { createContext } from 'react';

/**
 * Whether the fields inside hide their visible label, which still names them: for a field shown next to its name,
 * such as a value set by hand in the statement wizard.
 */
export const FieldLabelHidden = createContext(false);
