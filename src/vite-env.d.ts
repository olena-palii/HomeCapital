/// <reference types="vite/client" />

/** Main-process API exposed by `electron/preload.ts`. */
interface Window {
  api: import('@ipc/contract').Api;
}
