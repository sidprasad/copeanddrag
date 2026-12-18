import { clauseRows, formatValue, sourceLocation } from '../nearMissEvidence';

const formula = {
  text: 'some n.next',
  predicate: 'list',
  file: '/models/list.als',
  line: 8
};
const violation = { formula, cases: [] };

it('identifies the source clause when the provider supplies a location', () => {
  expect(sourceLocation(formula)).toBe('list.als:8');
  expect(
    sourceLocation({ ...formula, file: false, line: false })
  ).toBeUndefined();
});

it('keeps identical source occurrences distinct in both history orders', () => {
  for (const history of [
    [[0], [1]],
    [[1], [0]]
  ]) {
    const rows = clauseRows([formula, formula], [violation], history, [[0]]);
    expect(rows[0].violation).toBeUndefined();
    expect(rows[1].violation).toBe(violation);
    expect(rows[1].index).toBe(1);
  }
});

it('matches the full location when there is no history and preserves orphaned evidence', () => {
  const rules = [{ ...formula, line: 9 }, formula];
  const rows = clauseRows(rules, [violation]);
  expect(rows[0].violation).toBeUndefined();
  expect(rows[1].violation).toBe(violation);
  expect(clauseRows([], [violation])).toEqual([{ rule: formula, violation }]);
});

it('uses the reported expanded expression at the solver index', () => {
  const rows = clauseRows(
    [{ ...formula, text: 'list[]' }, formula],
    [violation],
    [[0]]
  );
  expect(rows[0]).toEqual({ index: 0, rule: formula, violation });
  expect(rows[1].violation).toBeUndefined();
});

it('uses Alloy syntax for tuples, the empty set and scalars', () => {
  expect(
    formatValue([
      ['A', 'B'],
      ['C', 'D']
    ]).text
  ).toBe('A -> B + C -> D');
  expect(formatValue([]).text).toBe('none');
  expect(formatValue(false).text).toBe('false');
  expect(formatValue(0).text).toBe('0');
  const tuples = Array.from({ length: 10 }, (_, i) => ['Node' + i]);
  expect(formatValue(tuples).omitted).toBe(2);
  expect(formatValue(tuples, true).text).toMatch(/Node9$/);
});
