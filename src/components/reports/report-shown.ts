import { createContext } from 'react';

/**
 * Called once a report page has shown its sections: after its first load, or when the loading indicator shows. The app
 * gives every mounted page its own function, so it knows which page calls, and keeps the page it left in sight until
 * the report it opened has called.
 */
export const ReportShownContext = createContext<() => void>(() => {});
