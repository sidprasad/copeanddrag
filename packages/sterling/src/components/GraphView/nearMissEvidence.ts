import type { NearMissFormula, NearMissViolation } from '@/sterling-connection';

export function sourceLocation({ file, line }: NearMissFormula) {
  const filename = file && file.split(/[\\/]/).pop();
  return filename && line ? `${filename}:${line}` : undefined;
}

export type BindingCase = NearMissViolation['cases'][number];
type Evaluation = BindingCase['evaluations'][number];

export function formatValue(value: Evaluation['value'], expanded = false) {
  if (!Array.isArray(value)) return { text: String(value), omitted: 0 };
  const rows = expanded ? value : value.slice(0, 8);
  return {
    text: rows.length
      ? rows.map((row) => row.join(' -> ')).join(' + ')
      : 'none',
    omitted: value.length - rows.length
  };
}

export function sameRules(a: number[], b: number[]) {
  return a.length === b.length && a.every((i) => b.includes(i));
}

export interface ClauseRow {
  rule: NearMissFormula;
  index?: number;
  violation?: NearMissViolation;
}

// Alloy appends to the history and Forge prepends. Use the new set of indices
// to distinguish occurrences of the same clause, even on the same line.
export function clauseRows(
  rules: NearMissFormula[],
  violations: NearMissViolation[] = [],
  history: number[][] = [],
  prior: number[][] = []
): ClauseRow[] {
  const rows: ClauseRow[] = rules.map((rule, index) => ({ rule, index }));
  const additions = history.filter(
    (set) => !prior.some((old) => sameRules(set, old))
  );
  const dropped = additions.length === 1 ? additions[0] : undefined;
  const candidates = dropped
    ? dropped.map((i) => rows[i]).filter(Boolean)
    : rows.slice();

  for (const violation of violations) {
    const { formula } = violation;
    const exact = candidates.findIndex(
      ({ rule }) =>
        rule.text === formula.text &&
        rule.file === formula.file &&
        rule.line === formula.line &&
        rule.predicate === formula.predicate &&
        rule.signature === formula.signature
    );
    // A provider may return an expanded formula. Pair by the reported
    // correction order in that case. Orphaned reports remain readable.
    const match =
      exact >= 0
        ? exact
        : dropped
        ? 0
        : candidates.findIndex(({ rule }) => rule.text === formula.text);
    const row = match >= 0 ? candidates.splice(match, 1)[0] : undefined;
    if (row) {
      row.rule = formula;
      row.violation = violation;
    } else {
      rows.push({ rule: formula, violation });
    }
  }
  return rows;
}
