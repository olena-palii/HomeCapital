import { ForeignIdField } from './fields';
import type { Field, LabelsOf } from './fields';
import { errorNotFound, errorUnknownReference } from './errors';
import type { Issue, Result } from './errors';

/** Rows of one import with labels replaced by ids, and the labels of the rows added on the way. */
export interface ResolvedLabels {
  /** One result per row, in order: the row with ids, or its issues. */
  results: Result<Record<string, unknown>>[];
  /** Labels of the added rows, by column (`category`). */
  created: Record<string, string[]>;
}

/**
 * Everything the core service does with its `ForeignIdField`s, through the services they point at:
 * checks ids, adds labels next to ids, and turns imported labels into ids.
 */
export class ForeignFields<TFields extends Record<string, Field>> {
  private readonly refs: { key: string; column: string; field: ForeignIdField }[];

  /** @param fields - fields of the service. */
  constructor(fields: TFields) {
    this.refs = Object.entries(fields)
      .filter((entry): entry is [string, ForeignIdField] => entry[1] instanceof ForeignIdField)
      .map(([key, field]) => ({ key, column: field.importName(key), field }));
  }

  /**
   * Checks that every id in `row` points at an existing row.
   * @param row - parsed row values; fields left out are not checked.
   * @returns one `Not found` issue per id that points at no row.
   */
  issues(row: Record<string, unknown>): Issue[] {
    const issues: Issue[] = [];
    for (const { key, field } of this.refs) {
      const id = row[key];
      if (typeof id === 'number' && field.source.get(id) === null)
        issues.push({ field: key, message: errorNotFound(id) });
    }
    return issues;
  }

  /**
   * Adds to every row the label of the row each id points at, under the column name (`category` for `category_id`),
   * for a field `withColor` its color under that name and `_color`, and for a field `withIcon` its icon under that name
   * and `_icon`; null when the id is empty or points at no row.
   * @param rows - rows with ids.
   * @returns the rows with labels.
   */
  addLabels<R extends object>(rows: R[]): (R & LabelsOf<TFields>)[] {
    if (this.refs.length === 0) return rows as (R & LabelsOf<TFields>)[];
    const labels = this.refs.map((ref) => {
      const colorKey = ref.field.colorKey as string | undefined;
      const iconKey = ref.field.iconKey as string | undefined;
      return {
        ...ref,
        byId: ref.field.source.labelsBy(ref.field.labelKey),
        colorById: colorKey === undefined ? undefined : ref.field.source.labelsBy(colorKey),
        iconById: iconKey === undefined ? undefined : ref.field.source.labelsBy(iconKey),
      };
    });
    return rows.map((row) => {
      const out = { ...row } as Record<string, unknown>;
      for (const { key, column, field, byId, colorById, iconById } of labels) {
        const id = out[key] as number;
        out[column] = byId.get(id) ?? null;
        // The row a blank cell points at, such as Unknown, has no color or icon of its own.
        const isDefault = id === field.importDefaultId;
        if (colorById) out[`${column}_color`] = isDefault ? null : (colorById.get(id) ?? null);
        if (iconById) out[`${column}_icon`] = isDefault ? null : (iconById.get(id) ?? null);
      }
      return out as R & LabelsOf<TFields>;
    });
  }

  /**
   * Replaces the label in each `ForeignIdField` of every row with the id of the row it names.
   * Each source's labels are read once and matched by `matchKey`; an unknown label adds a row when the field
   * allows it, and later rows reuse that id.
   * @param rows - valid parsed rows of one import; `ForeignIdField`s hold labels.
   * @returns per row the row with ids, an issue for a label that names no row, or the source's issues when adding
   * it failed; and the labels of the added rows.
   */
  resolveLabels(rows: Record<string, unknown>[]): ResolvedLabels {
    const created: Record<string, string[]> = {};
    const idsByKey = new Map<string, Map<unknown, number>>();
    const resolve = (row: Record<string, unknown>): Result<Record<string, unknown>> => {
      const out = { ...row };
      for (const { key, column, field } of this.refs) {
        const label = row[key];
        if (typeof label !== 'string') continue;
        const { source, labelKey } = field;
        let ids = idsByKey.get(key);
        if (!ids) {
          ids = new Map([...source.labelsBy(labelKey)].map(([id, text]) => [source.matchKey(labelKey, text), id]));
          idsByKey.set(key, ids);
        }
        const matchKey = source.matchKey(labelKey, label);
        let id = ids.get(matchKey);
        if (id === undefined && field.isAutoCreate) {
          const added = source.createImported({ [labelKey]: label });
          if (!added.ok) return { ok: false, issues: added.issues.map(({ message }) => ({ field: key, message })) };
          id = added.data.id;
          ids.set(matchKey, id);
          (created[column] ??= []).push(label);
        }
        if (id === undefined)
          return { ok: false, issues: [{ field: key, message: errorUnknownReference(column, label) }] };
        out[key] = id;
      }
      return { ok: true, data: out };
    };
    return { results: rows.map(resolve), created };
  }
}
