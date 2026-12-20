export type ClientErrorKind = 'offline' | 'unreachable' | 'throttled' | 'server' | 'client' | 'cooldown';

export class ClientError extends Error {
  constructor(
    readonly kind: ClientErrorKind,
    message: string,
    readonly throttleWaitMs?: number,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ClientError';
  }
}
