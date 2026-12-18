import type { NearMissFormula, NearMissViolation } from '@/sterling-connection';
import type { EvidenceFocus } from '../../state/data/data';

export function sourceLocation({ file, line }: NearMissFormula) {
  const filename = file && file.split(/[\\/]/).pop();
  return filename && line ? `${filename}:${line}` : undefined;
}

export type BindingCase = NearMissViolation['cases'][number];
type Evaluation = BindingCase['evaluations'][number];

export function hasDiagramEvidence({ bindings, evaluations }: BindingCase) {
  return (
    bindings.length > 0 ||
    evaluations.some(
      ({ value, tuples }) =>
        (Array.isArray(value) && value.length > 0) || !!tuples?.length
    )
  );
}

export function formatValue(
  value: Evaluation['value'],
  expanded = false,
  separator = ' + '
) {
  if (!Array.isArray(value)) return { text: String(value), omitted: 0 };
  const rows = expanded ? value : value.slice(0, 8);
  return {
    text: rows.length
      ? rows.map((row) => row.join(' -> ')).join(separator)
      : 'none',
    omitted: value.length - rows.length
  };
}

// Array keys preserve direction, field identity and punctuation in atom labels.
function edgeKey(relation: string, source: string, target: string) {
  return JSON.stringify([relation, source, target]);
}

// Use every reported tuple, even when its printed value is collapsed. A
// derived pair is evidence about atoms, not a claim that a field links them.
export function diagramEvidence(
  violations: NearMissViolation[],
  focus?: EvidenceFocus
) {
  const atoms = new Set<string>();
  const edges = new Set<string>();
  violations.forEach(({ cases }, clause) => {
    if (focus && focus.clause !== clause) return;
    cases.forEach(({ bindings, evaluations }, binding) => {
      if (focus?.binding !== undefined && focus.binding !== binding) return;
      for (const b of bindings) atoms.add(String(b.atom));
      for (const { value, relation, tuples } of evaluations) {
        if (Array.isArray(value)) {
          for (const row of value)
            for (const atom of row) atoms.add(String(atom));
        }
        for (const row of tuples ?? []) {
          for (const atom of row) atoms.add(String(atom));
          if (relation && row.length === 2) {
            edges.add(edgeKey(relation, String(row[0]), String(row[1])));
          }
        }
      }
    });
  });
  return {
    atoms: [...atoms],
    matches: (relation: string, source: string, target: string) =>
      edges.has(edgeKey(relation, source, target))
  };
}
