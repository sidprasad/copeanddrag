import {
  sourceLocation,
  diagramEvidence,
  formatValue,
  hasDiagramEvidence
} from '../nearMissEvidence';

const formula = {
  text: 'all d: Disk | lone d.copies',
  predicate: 'separated',
  file: '/models/storage.frg',
  line: 5
};

it('identifies the source rule and handles formulas without a source location', () => {
  expect(sourceLocation(formula)).toBe('storage.frg:5');
  expect(
    sourceLocation({
      text: 'no Disk',
      predicate: false,
      file: false,
      line: false
    })
  ).toBeUndefined();
});

const copies = (disk: string, count: number) => {
  const replicas = Array.from({ length: count }, (_, i) => [`Replica${i}`]);
  return {
    bindings: [{ variable: 'd', atom: disk }],
    evaluations: [
      {
        expression: disk + '.copies',
        value: replicas,
        relation: 'copies',
        tuples: replicas.map((row) => [disk, ...row])
      }
    ]
  };
};

it('highlights all bindings and tuples, independent of text expansion', () => {
  const cases = [copies('Disk0', 9), copies('Disk1', 1)];
  const { atoms, matches } = diagramEvidence([{ formula, cases }]);
  expect(atoms).toEqual([
    'Disk0',
    ...cases[0].evaluations[0].value.flat(),
    'Disk1'
  ]);
  expect(matches('copies', 'Disk0', 'Replica8')).toBe(true);
  expect(matches('copies', 'Disk1', 'Replica0')).toBe(true);
  expect(matches('copies', 'Replica0', 'Disk1')).toBe(false);
  expect(matches('moved', 'Disk1', 'Replica0')).toBe(false);
  expect(formatValue(cases[0].evaluations[0].value)).toEqual({
    text: 'Replica0 + Replica1 + Replica2 + Replica3 + Replica4 + Replica5 + Replica6 + Replica7',
    omitted: 1
  });
  expect(formatValue(cases[0].evaluations[0].value, true).text).toMatch(
    /Replica8$/
  );
});

it('isolates a clause or a specific binding, including a binding with an empty field', () => {
  const violations = [
    { formula, cases: [copies('A', 2), copies('B', 0)] },
    { formula, cases: [copies('C', 2)] }
  ];
  const first = diagramEvidence(violations, { clause: 0 });
  expect(first.atoms).toEqual(['A', 'Replica0', 'Replica1', 'B']);
  expect(first.matches('copies', 'C', 'Replica0')).toBe(false);
  expect(diagramEvidence(violations, { clause: 0, binding: 1 }).atoms).toEqual([
    'B'
  ]);
  expect(diagramEvidence(violations, { clause: 1, binding: 0 }).atoms).toEqual([
    'C',
    'Replica0',
    'Replica1'
  ]);
});

it('keeps derived pairs and ternary fields out of the binary edge highlights', () => {
  const { atoms, matches } = diagramEvidence([
    {
      formula,
      cases: [
        {
          bindings: [{ variable: 'r', atom: 0 }],
          evaluations: [
            { expression: '^next', value: [['A', 'B']] },
            {
              expression: 'entries',
              value: [['A', 0, 'C']],
              relation: 'entries',
              tuples: [['A', 0, 'C']]
            },
            {
              expression: 'copies.r',
              multiplicity: 'some',
              value: [],
              relation: 'copies',
              tuples: []
            },
            { expression: 'some copies', value: false }
          ]
        }
      ]
    }
  ]);
  expect(atoms).toEqual(['0', 'A', 'B', 'C']);
  expect(matches('next', 'A', 'B')).toBe(false);
  expect(matches('entries', 'A', 'C')).toBe(false);
  expect(matches('copies', 'A', '0')).toBe(false);
});

it('uses union and product syntax for tuples and distinguishes scalar values', () => {
  expect(
    formatValue([
      ['D0', 'R0'],
      ['D1', 'R1']
    ]).text
  ).toBe('D0 -> R0 + D1 -> R1');
  expect(formatValue([])).toEqual({ text: 'none', omitted: 0 });
  expect(formatValue(false)).toEqual({ text: 'false', omitted: 0 });
  expect(formatValue(2)).toEqual({ text: '2', omitted: 0 });
});

it('does not invent evidence when the provider supplies only source or a scalar', () => {
  expect(diagramEvidence([{ formula, cases: [] }]).atoms).toEqual([]);
  expect(
    hasDiagramEvidence({
      bindings: [],
      evaluations: [{ expression: 'p', value: false }]
    })
  ).toBe(false);
});
