/**
 * Classification of a failed third-party call:
 * - `offline`: the OS reports no network.
 * - `unreachable`: no response arrived (DNS failure, refused connection, timeout).
 * - `throttled`: HTTP 429.
 * - `server`: HTTP 501-599.
 * - `client`: any other failure (500, other non-2xx, invalid or unexpected response).
 * - `cooldown`: not sent, because an earlier failure put the server or URL on cooldown; the message names both.
 */
export type ClientErrorKind = 'offline' | 'unreachable' | 'throttled' | 'server' | 'client' | 'cooldown';

/** Failure of a third-party call, classified by `kind` so callers can react without knowing HTTP details. */
export class ClientError extends Error {
  constructor(
    readonly kind: ClientErrorKind,
    message: string,
    readonly throttleWaitMs?: number,
  ) {
    super(message);
    this.name = 'ClientError';
  }
}
