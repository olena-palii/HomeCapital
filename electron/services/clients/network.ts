/**
 * Reads the OS network state. Defaults to always online (true).
 */
let onlineCheck: () => boolean = () => true;

/**
 * Sets how the OS network state is read. Called once at startup.
 * @param check - returns false when the OS reports no network (in Electron: `() => net.isOnline()`).
 */
export function setOnlineCheck(check: () => boolean): void {
  onlineCheck = check;
}

/**
 * OS network state.
 * @returns whether the OS reports a network.
 */
export function isOnline(): boolean {
  return onlineCheck();
}
