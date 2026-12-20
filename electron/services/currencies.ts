import type { InferInsertModel, InferSelectModel } from 'drizzle-orm';
import type { currencies, ListResult, SortSpec } from '@db';
import { ReadService, BooleanField, errorNotFound, errorLastDefault } from './core';
import type { FilterDtoOf, ListOptions, Status } from './core';

const fields = {
  default: new BooleanField('default').optional(),
} as const;

export type CurrencyDto = InferSelectModel<typeof currencies>;
export type CurrencyInsert = InferInsertModel<typeof currencies>;
export type CurrencyField = keyof CurrencyDto;

export class CurrencyService extends ReadService<CurrencyDto, CurrencyInsert, typeof fields> {
  protected fields = fields;
  private readonly defaultAddedListeners: ((code: string) => void)[] = [];
  private readonly defaultsChangedListeners: (() => void)[] = [];
  protected searchColumns: CurrencyField[] = ['code', 'name', 'symbol'];
  protected defaultSort: SortSpec<CurrencyDto>[] = [
    { column: 'priority', order: 'asc', nulls: 'last' },
    { column: 'code', order: 'asc' },
  ];

  override list(
    options: ListOptions<FilterDtoOf<typeof fields>, CurrencyDto> = {},
  ): ListResult<CurrencyDto> & { defaultCount: number } {
    return { ...super.list(options), defaultCount: this.repository.find({ default: true }).length };
  }

  defaultCodes(): string[] {
    return this.repository
      .find({ default: true })
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
      .map((c) => c.code);
  }

  onDefaultAdded(listener: (code: string) => void): void {
    this.defaultAddedListeners.push(listener);
  }

  onDefaultsChanged(listener: () => void): void {
    this.defaultsChangedListeners.push(listener);
  }

  private notifyDefaultsChanged(): void {
    for (const listener of this.defaultsChangedListeners) listener();
  }

  favorite(id: number): Status {
    const existing = this.repository.find({ id })[0];
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (existing.default) return { ok: true };
    const priorities = this.allPriorities();
    const next = priorities.length === 0 ? 1 : Math.max(...priorities) + 1;
    this.repository.update([id], { default: true, priority: next });
    for (const listener of this.defaultAddedListeners) listener(existing.code);
    this.notifyDefaultsChanged();
    return { ok: true };
  }

  unfavorite(id: number): Status {
    const existing = this.repository.find({ id })[0];
    if (!existing) return { ok: false, issues: [{ message: errorNotFound(id) }] };
    if (!existing.default) return { ok: true };
    if (this.repository.find({ default: true }).length === 1)
      return { ok: false, issues: [{ message: errorLastDefault }] };
    const removedPriority = existing.priority ?? 0;
    this.repository.update([id], { default: false, priority: null });
    const defaultsAfterRemoved = this.repository
      .find({ default: true })
      .filter((c) => c.priority !== null && c.priority > removedPriority)
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));
    for (const row of defaultsAfterRemoved) {
      this.repository.update([row.id], { priority: (row.priority ?? 0) - 1 });
    }
    this.notifyDefaultsChanged();
    return { ok: true };
  }

  moveUp(id: number): Status {
    return this.swapWithNeighbour(id, -1);
  }

  moveDown(id: number): Status {
    return this.swapWithNeighbour(id, +1);
  }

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
    this.notifyDefaultsChanged();
    return { ok: true };
  }

  private allPriorities(): number[] {
    return this.repository
      .find({})
      .map((c) => c.priority)
      .filter((p): p is number => p !== null);
  }
}
