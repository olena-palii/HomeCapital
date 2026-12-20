import { describe, expect, it } from 'vitest';
import { numberInput } from '../../../src/pages/shared/operations';

describe('numberInput reasons', () => {
  it('an empty number is null, so the backend answers that it is required', () => {
    expect(numberInput('')).toBeNull();
  });

  it('text that is no number goes as typed, so the backend names it and not NaN', () => {
    expect(numberInput('.')).toBe('.');
    expect(numberInput('12.5')).toBe(12.5);
  });
});
