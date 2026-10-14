import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { currencies, SortSpec } from '@db';
import { ReadService, BooleanField, errorNotFound } from './core';
import type { Status } from './core';

const fields = {
  default: new BooleanField('default').optional(),
} as const;

export type CurrencyDto = InferSelectModel<typeof currencies>;
export type CurrencyInsert = InferInsertModel<typeof currencies>;
export type CurrencyField = keyof CurrencyDto;

export class CurrencyService extends ReadService<CurrencyDto, CurrencyInsert, typeof fields> {
  protected fields = fields;
  /** Called with the code of a currency that has just become default. */
  private readonly defaultAddedListeners: ((code: string) => void)[] = [];
  protected searchColumns: CurrencyField[] = ['code', 'name', 'symbol'];
  protected defaultSort: SortSpec<CurrencyDto>[] = [
    { column: 'priority', order: 'asc', nulls: 'last' },
    { column: 'code', order: 'asc' },
  ];

  /**
   * Codes of the default currencies, in the user's priority order.
   * @returns default currency codes.
   */
  defaultCodes(): string[] {
    return this.repository
      .find({ default: true })
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
      .map((c) => c.code);
  }

  /**
   * Registers a listener called when a currency becomes default.
   * @param listener - receives the currency code.
   */
  onDefaultAdded(listener: (code: string) => void): void {
    this.defaultAddedListeners.push(listener);
  }

  /**
   * Promotes a currency to default, assigning `priority = max(priority) + 1` (or 1 if no defaults yet).
   * No-op success when the row is already default. Returns an issue when the id is unknown.
   */
  favorite(id: number): Status {
    const existing = this.repository.find({ id })[0];
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (existing.default) return { ok: true };
    const priorities = this.allPriorities();
    const next = priorities.length === 0 ? 1 : Math.max(...priorities) + 1;
    this.repository.update([id], { default: true, priority: next });
    for (const listener of this.defaultAddedListeners) listener(existing.code);
    return { ok: true };
  }

  /**
   * Demotes a default currency, clearing its priority and renumbering remaining defaults to stay dense `1..N-1`.
   * No-op success when the row is not default. Returns an issue when the id is unknown.
   */
  unfavorite(id: number): Status {
    const existing = this.repository.find({ id })[0];
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (!existing.default) return { ok: true };
    const removedPriority = existing.priority ?? 0;
    this.repository.update([id], { default: false, priority: null });
    const survivors = this.repository
      .find({ default: true })
      .filter((c) => c.priority !== null && c.priority > removedPriority)
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    for (const row of survivors) {
      this.repository.update([row.id], { priority: (row.priority ?? 0) - 1 });
    }
    return { ok: true };
  }

  /**
   * Swaps `priority` with the default neighbour above. No-op when already top, when the row is not default,
   * or when the neighbour cannot be located. Returns an issue when the id is unknown.
   */
  moveUp(id: number): Status {
    return this.swapWithNeighbour(id, -1);
  }

  /**
   * Swaps `priority` with the default neighbour below. No-op when already bottom, when the row is not default,
   * or when the neighbour cannot be located. Returns an issue when the id is unknown.
   */
  moveDown(id: number): Status {
    return this.swapWithNeighbour(id, +1);
  }

  /**
   * Shared mover for `moveUp`/`moveDown`: swaps `priority` with the default row at `priority + delta`.
   * No-op success when the row is not default, has no priority, the target priority is above the top (<1),
   * or no neighbour holds that priority. Returns an issue when the id is unknown.
   */
  private swapWithNeighbour(id: number, delta: -1 | 1): Status {
    const existing = this.repository.find({ id })[0];
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (!existing.default || existing.priority === null) return { ok: true };
    const targetPriority = existing.priority + delta;
    if (targetPriority < 1) return { ok: true };
    const neighbour = this.repository.find({ priority: targetPriority })[0];
    if (!neighbour) return { ok: true };
    this.repository.update([id], { priority: targetPriority });
    this.repository.update([neighbour.id], { priority: existing.priority });
    return { ok: true };
  }

  /**
   * Returns the non-null `priority` values across all currencies, used to compute the next default's slot.
   */
  private allPriorities(): number[] {
    return this.repository
      .find({})
      .map((c) => c.priority)
      .filter((p): p is number => p !== null);
  }
}
