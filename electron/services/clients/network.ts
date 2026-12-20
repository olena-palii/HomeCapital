let onlineCheck: () => boolean = () => true;

export function setOnlineCheck(osReportsNetwork: () => boolean): void {
  onlineCheck = osReportsNetwork;
}

export function isOnline(): boolean {
  return onlineCheck();
}

export const OFFLINE_MESSAGE = 'No network connection';
