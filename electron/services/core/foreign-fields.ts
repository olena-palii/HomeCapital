import { ForeignIdField } from './fields';
import type { Field, LabelsOf } from './fields';
import { errorNotFound, errorUnknownReference } from './errors';
import type { Issue, Result } from './errors';

type ImportColumn = string;

export interface ResolvedLabels {
  results: Result<Record<string, unknown>>[];
  created: Record<ImportColumn, string[]>;
}

export class ForeignFields<TFields extends Record<string, Field>> {
  private readonly refs: { key: string; column: string; field: ForeignIdField }[];

  constructor(fields: TFields) {
    this.refs = Object.entries(fields)
      .filter((entry): entry is [string, ForeignIdField] => entry[1] instanceof ForeignIdField)
      .map(([key, field]) => ({ key, column: field.importName(key), field }));
  }

  issues(row: Record<string, unknown>): Issue[] {
    const issues: Issue[] = [];
    for (const { key, field } of this.refs) {
      const id = row[key];
      if (typeof id === 'number' && field.source.get(id) === null)
        issues.push({ field: key, message: errorNotFound(id) });
    }
    return issues;
  }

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
        const pointsAtBlankCellDefault = id === field.importDefaultId;
        if (colorById) out[`${column}_color`] = pointsAtBlankCellDefault ? null : (colorById.get(id) ?? null);
        if (iconById) out[`${column}_icon`] = pointsAtBlankCellDefault ? null : (iconById.get(id) ?? null);
      }
      return out as R & LabelsOf<TFields>;
    });
  }

  resolveLabels(validRowsOfOneImport: Record<string, unknown>[]): ResolvedLabels {
    const created: Record<string, string[]> = {};
    const idsByMatchKeyPerField = new Map<string, Map<unknown, number>>();
    const resolve = (row: Record<string, unknown>): Result<Record<string, unknown>> => {
      const out = { ...row };
      for (const { key, column, field } of this.refs) {
        const label = row[key];
        if (typeof label !== 'string') continue;
        const { source, labelKey } = field;
        let ids = idsByMatchKeyPerField.get(key);
        if (!ids) {
          ids = new Map([...source.labelsBy(labelKey)].map(([id, text]) => [source.matchKey(labelKey, text), id]));
          idsByMatchKeyPerField.set(key, ids);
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
    return { results: validRowsOfOneImport.map(resolve), created };
  }
}
