import { createContext } from 'react';

/**
 * Called once a report page has shown its sections: after its first load, or when the loading indicator shows. The app
 * keeps the page it left in sight until then.
 */
export const ReportShownContext = createContext<() => void>(() => {});
