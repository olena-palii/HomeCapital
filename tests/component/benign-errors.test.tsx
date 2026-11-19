import { describe, expect, it } from 'vitest';
import { ignoreBenignErrors, isBenignError } from '../../src/benign-errors';

const resizeObserverLoop = 'ResizeObserver loop completed with undelivered notifications.';

describe('benign errors', () => {
  it('the ResizeObserver loop error is benign, other errors are not', () => {
    expect(isBenignError(resizeObserverLoop)).toBe(true);
    expect(isBenignError('Cannot read properties of undefined')).toBe(false);
  });

  it('ignoreBenignErrors keeps a benign error out of the console', () => {
    ignoreBenignErrors();
    const event = new ErrorEvent('error', { message: resizeObserverLoop, cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });
});
