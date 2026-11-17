import { expect } from 'vitest';
import type { Result } from '@services';
import { ClientError } from '@services/clients/errors';

export function unwrap<T>(res: Result<T>): T {
  if (!res.ok) throw new Error(res.issues.map((i) => i.message).join('; '));
  return res.data;
}

/** Awaits a call expected to fail and returns its `ClientError`; fails the test if it resolves or throws anything else. */
export async function expectClientError(promise: Promise<unknown>): Promise<ClientError> {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ClientError);
  return err as ClientError;
}
