import { createContext } from 'react';

export const ReportShownContext = createContext<() => void>(() => {});
