let onlineCheck: () => boolean = () => true;

/**
 * Sets how the OS network state is read. Called once at startup.
 * @param check - returns false when the OS reports no network (in Electron: `() => net.isOnline()`).
 */
export function setOnlineCheck(check: () => boolean): void {
  onlineCheck = check;
}

export function isOnline(): boolean {
  return onlineCheck();
}

export const OFFLINE_MESSAGE = 'No network connection';
