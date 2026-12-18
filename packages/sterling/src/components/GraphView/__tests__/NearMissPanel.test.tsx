/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 */
import { StrictMode } from 'react';
import { Provider } from 'react-redux';
import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  buttonClicked,
  dataReceived,
  sterlingConnected,
  type DatumParsed,
  type NearMissReport,
  type Click
} from '@/sterling-connection';
import data from '../../../state/data/dataSlice';
import provider from '../../../state/provider/providerSlice';
import { useSterlingSelector } from '../../../state/hooks';
import { selectActiveDatum } from '../../../state/selectors';
import { NearMissPanel } from '../NearMissPanel';

const rules = [
  'all n: Node | n not in n.^next',
  'all n: Node | some n.next'
].map((text, i) => ({
  text,
  file: 'list.als',
  line: 4 + i,
  predicate: 'list'
}));
const base = {
  generatorName: 'list',
  data: '',
  format: 'alloy',
  parsed: {}
};
const original = { ...base, id: '1', nearMissOptions: { rules, fixed: [] } };

function Panel() {
  const datum = useSterlingSelector(selectActiveDatum);
  return datum && <NearMissPanel key={datum.id} datum={datum} />;
}

function setup(eligible = rules) {
  const requests: Click[] = [];
  const record: Middleware = () => (next) => (action) => {
    if (buttonClicked.match(action)) requests.push(action.payload);
    return next(action);
  };
  const store = configureStore({
    reducer: { data, provider, ui: () => ({ mainView: 'GraphView' }) },
    middleware: [record]
  });
  const enter = (d: DatumParsed<{}>) =>
    act(() => {
      store.dispatch(dataReceived({ enter: [d] }));
    });
  store.dispatch(sterlingConnected());
  enter({
    ...original,
    core: ['some Node'],
    nearMissOptions: {
      rules: eligible,
      fixed: [{ ...rules[0], text: 'one Head' }]
    }
  });
  render(
    <StrictMode>
      <Provider store={store}>
        <Panel />
      </Provider>
    </StrictMode>
  );
  const receive = (id: string, report: NearMissReport) =>
    enter({ ...base, id, nearMiss: report });
  return { requests, receive, store };
}

const witness = (previous: number[][], rule: number): NearMissReport => ({
  originalId: '1',
  previous,
  keep: [],
  more: 'available',
  violations: [
    {
      formula: rules[rule],
      cases: [
        {
          bindings: [{ variable: 'n', atom: 'Node$2' }],
          evaluations: [{ expression: 'n.next', value: [] }]
        }
      ]
    }
  ]
});

const check = (index: number) =>
  screen.getByLabelText('Require ' + rules[index].text) as HTMLInputElement;
const find = () => screen.getByText('Find counterfactual') as HTMLButtonElement;
const status = () =>
  Array.from(
    document.querySelectorAll('.cf-row'),
    (row) => row.children[1].textContent
  );

it('opens the first instance once, with the source, bindings and requirements in one table', () => {
  const { receive, requests } = setup();
  expect(requests).toHaveLength(1);
  expect(requests[0].context).toMatchObject({
    originalId: '1',
    keep: [],
    previous: []
  });
  receive('2', witness([[1]], 1));
  expect(screen.getAllByRole('heading')).toHaveLength(1);
  expect(screen.getByText('Counterfactual 1')).toBeTruthy();
  expect(
    screen.getAllByRole('columnheader').map((el) => el.textContent)
  ).toEqual(['Clause', 'This instance', 'Require']);
  expect(document.querySelectorAll('.cf-clause > code')[1].textContent).toBe(
    rules[1].text
  );
  expect(screen.getByText('list.als:5').title).toBe('list.als');
  expect(status()).toEqual(['Holds', 'Relaxed']);
  expect(check(0).checked).toBe(false);
  expect(check(1).checked).toBe(false);
  expect(find().disabled).toBe(true);
  const values = screen.getByText('Instance values').parentElement;
  expect(values?.contains(screen.getByText('n = Node$2'))).toBe(true);
  expect(values?.contains(screen.getByText('n.next = none'))).toBe(true);
  expect(screen.queryByText('Highlight')).toBeNull();
  expect(screen.queryByText('Rules')).toBeNull();
  expect(
    screen.getByText('UNSAT core').closest('details')?.hasAttribute('open')
  ).toBe(false);
  expect(
    screen
      .getByText('Fixed requirements (1)')
      .closest('details')
      ?.hasAttribute('open')
  ).toBe(false);
  fireEvent.click(screen.getByText('Relaxed'));
  expect(screen.queryByText('n = Node$2')).toBeNull();
  expect(screen.queryByText('Instance values')).toBeNull();
  fireEvent.click(screen.getByText('Relaxed'));
  expect(screen.getByText('n.next = none')).toBeTruthy();
  expect(requests).toHaveLength(1);
});

it.each(
  [
    [[0], [1]],
    [[1], [0]]
  ].map((history) => ({ history }))
)(
  'navigates cached results with either history order $history',
  ({ history }) => {
    const { receive, requests, store } = setup();
    receive('2', witness([[1]], 1));
    fireEvent.click(screen.getByText('Next'));
    expect(requests[1].context.previous).toEqual([[1]]);
    receive('3', witness(history, 0));
    expect(status()).toEqual(['Relaxed', 'Holds']);
    fireEvent.click(screen.getByText('Previous'));
    expect(screen.getByText('Counterfactual 1')).toBeTruthy();
    expect(status()).toEqual(['Holds', 'Relaxed']);
    fireEvent.click(screen.getByText('Next'));
    expect(requests).toHaveLength(2);
    fireEvent.click(screen.getByText('Next'));
    act(() => {
      store.dispatch(
        dataReceived({
          update: [
            {
              ...base,
              id: '3',
              nearMiss: {
                ...witness(history, 0),
                more: 'exhausted'
              } as NearMissReport
            }
          ]
        })
      );
    });
    expect(screen.getByText('Counterfactual 2 of 2')).toBeTruthy();
    expect(screen.getByText('Next').hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByText('Previous'));
    expect(screen.getByText('Counterfactual 1 of 2')).toBeTruthy();
  }
);

it('only changes the instance when a search succeeds and reuses matching results', () => {
  const { receive, requests } = setup();
  receive('2', witness([[1]], 1));
  fireEvent.click(check(1));
  expect(requests).toHaveLength(1);
  expect(check(1).checked).toBe(true);
  expect(status()).toEqual(['Holds', 'Relaxed']);
  expect(screen.getByText('Next').hasAttribute('disabled')).toBe(true);
  fireEvent.click(find());
  expect(requests[1].context).toMatchObject({ keep: [1], previous: [] });
  expect(check(1).disabled).toBe(true);
  receive('3', {
    ...witness([[0]], 0),
    keep: [1],
    more: 'exhausted'
  } as NearMissReport);
  expect(status()).toEqual(['Relaxed', 'Holds']);
  expect(check(1).checked).toBe(true);
  expect(screen.queryByText('Previous')).toBeNull();
  expect(screen.queryByText('Next')).toBeNull();
  fireEvent.click(check(1));
  fireEvent.click(find());
  expect(requests).toHaveLength(2);
  expect(status()).toEqual(['Holds', 'Relaxed']);
});

it.each([{}, { keep: [0, 1] }])(
  'retains the witness and submitted requirements on failure %j',
  (reply) => {
    const { receive, requests, store } = setup();
    receive('2', witness([[1]], 1));
    fireEvent.click(check(0));
    fireEvent.click(check(1));
    fireEvent.click(find());
    receive('3', { originalId: '1', reason: 'fixed-unsat', ...reply });
    expect(store.getState().data.active).toBe('2');
    expect(store.getState().data.datumIds).toEqual(['1', '2']);
    expect(status()).toEqual(['Holds', 'Relaxed']);
    expect(screen.getByText(/previous instance is still shown/)).toBeTruthy();
    expect(check(0).checked && check(1).checked).toBe(true);
    expect(find().disabled).toBe(true);
    fireEvent.click(check(0));
    expect(screen.queryByText(/previous instance is still shown/)).toBeNull();
    fireEvent.click(find());
    expect(requests[2].context).toMatchObject({ keep: [1], previous: [] });
    receive('4', { ...witness([[0]], 0), keep: [1] });
    expect(check(1).checked).toBe(true);
    expect(check(0).checked).toBe(false);
  }
);

it('resets to the displayed result after a failed refinement', () => {
  const { receive, store } = setup();
  receive('2', witness([[1]], 1));
  fireEvent.click(check(1));
  fireEvent.click(find());
  receive('3', { originalId: '1', reason: 'fixed-unsat' });
  fireEvent.click(screen.getByText('Reset'));
  expect(check(1).checked).toBe(false);
  expect(screen.getByText('Next').hasAttribute('disabled')).toBe(false);
  expect(store.getState().data.failedSearches).toEqual({});
});

it('never asserts that a clause holds when there is no instance', () => {
  const { receive } = setup();
  receive('2', { originalId: '1', reason: 'fixed-unsat', keep: [] });
  expect(screen.getByText(/fixed requirements are inconsistent/)).toBeTruthy();
  expect(screen.queryByText('Holds')).toBeNull();
  expect(screen.queryByText('This instance')).toBeNull();
});

it('filters by source without changing solver indices or clearing hidden choices', () => {
  const { receive, requests } = setup([
    ...rules,
    ...[0, 1, 2, 3].map((i) => ({
      ...rules[0],
      text: 'some Node' + i,
      line: 20 + i
    }))
  ]);
  receive('2', witness([[1]], 1));
  const filter = screen.getByRole('searchbox');
  fireEvent.click(check(0));
  fireEvent.click(screen.getByText('Relaxed only'));
  expect(status()).toEqual(['Relaxed']);
  fireEvent.click(screen.getByText('All clauses'));
  fireEvent.change(filter, { target: { value: 'list.als:23' } });
  const last = screen.getByRole('checkbox');
  fireEvent.click(last);
  fireEvent.change(filter, { target: { value: '' } });
  expect(check(0).checked).toBe(true);
  fireEvent.click(find());
  expect(requests[1].context.keep).toEqual([0, 5]);
});

it('keeps multiple bindings and non-uniform evaluations verbatim without repeating bound variables', () => {
  const { receive } = setup();
  receive('2', {
    originalId: '1',
    violations: [
      {
        formula: rules[0],
        cases: [0, 1, 2, 3].map((i) => ({
          bindings: [{ variable: 'n', atom: 'Node' + i }],
          evaluations: [
            { expression: 'n', value: [['Node' + i]] },
            { expression: 'n.^next', value: [['Node0'], ['Node1']] }
          ]
        }))
      },
      {
        formula: rules[1],
        cases: [
          {
            bindings: [
              { variable: 'p', atom: 'Head0' },
              { variable: 'q', atom: 'Node2' }
            ],
            evaluations: [{ expression: 'p.next = q', value: false }]
          }
        ]
      }
    ]
  });
  expect(status()).toEqual(['Relaxed', 'Relaxed']);
  expect(screen.getAllByText('n = Node0')).toHaveLength(1);
  expect(screen.getByText('n.^next = Node0 + Node1')).toBeTruthy();
  expect(screen.queryByText('n = Node3')).toBeNull();
  fireEvent.click(screen.getByText('Show all 4 bindings'));
  expect(screen.getByText('n = Node3')).toBeTruthy();
  expect(screen.getByText('p = Head0')).toBeTruthy();
  expect(screen.getByText('q = Node2')).toBeTruthy();
  expect(screen.getByText('p.next = q = false')).toBeTruthy();
});
