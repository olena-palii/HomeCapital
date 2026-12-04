/**
 * Set on a field while Esc in it is its own, such as clearing a search: a dialog around it then stays open. A dialog
 * sees Esc before the field does, so the field cannot stop it by handling the key.
 */
export const escapeClearsAttribute = 'data-escape-clears';
