/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 */
import { StrictMode, useEffect } from 'react';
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
import { useEvidenceRenderer } from '../useEvidenceRenderer';
import { NearMissPanel } from '../NearMissPanel';

const rules = ['some copies.r', 'lone d.copies'].map((text, i) => ({
  text,
  file: 'storage.frg',
  line: 4 + i,
  predicate: i ? 'separated' : 'stored'
}));
const base = {
  generatorName: 'placement',
  data: '',
  format: 'alloy',
  parsed: {}
};
const original = { ...base, id: '1', nearMissOptions: { rules, fixed: [] } };

function Panel() {
  const datum = useSterlingSelector(selectActiveDatum);
  return datum && <NearMissPanel key={datum.id} datum={datum} />;
}

function setup() {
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
  enter(original);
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
      cases: [{ bindings: [{ variable: 'd', atom: 'Disk1' }], evaluations: [] }]
    }
  ]
});

it('starts once, shows the reported clause and navigates cached results', () => {
  const { receive, requests, store } = setup();
  expect(requests).toHaveLength(1);
  expect(requests[0].context).toMatchObject({
    originalId: '1',
    keep: [],
    previous: []
  });
  receive('2', witness([[1]], 1));
  expect(screen.getByText('storage.frg:5')).toBeTruthy();
  expect(screen.getByText('d = Disk1')).toBeTruthy();
  expect(document.querySelector('pre')?.textContent).toBe('lone d.copies');
  fireEvent.click(screen.getByText('Next'));
  expect(requests[1].context.previous).toEqual([[1]]);
  receive('3', witness([[0], [1]], 0));
  fireEvent.click(screen.getByText('Previous'));
  expect(screen.getByText('Counterfactual 1')).toBeTruthy();
  fireEvent.click(screen.getByText('Next'));
  expect(screen.getByText('Counterfactual 2')).toBeTruthy();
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
              ...witness([[0], [1]], 0),
              more: 'exhausted'
            } as NearMissReport
          }
        ]
      })
    );
  });
  expect(screen.getByText('Counterfactual 2 of 2')).toBeTruthy();
  expect(
    screen.getByText('Next').closest('button')?.hasAttribute('disabled')
  ).toBe(true);
  fireEvent.click(screen.getByText('Previous'));
  expect(screen.getByText('Counterfactual 1 of 2')).toBeTruthy();
});

it('shows the relaxed clause and uses the reported expressions as headers', () => {
  const { receive, requests } = setup();
  receive('2', {
    originalId: '1',
    previous: [[1]],
    more: 'exhausted',
    violations: [
      {
        formula: rules[1],
        cases: [0, 1].map((i) => ({
          bindings: [{ variable: 'd', atom: `inventory/Disk$${i}` }],
          evaluations: [
            {
              expression: 'd.copies',
              multiplicity: 'lone',
              value: [
                [`inventory/Replica$${4 - 2 * i}`],
                [`inventory/Replica$${5 - 2 * i}`]
              ]
            }
          ]
        }))
      }
    ]
  });
  expect(screen.getByRole('heading', { name: 'Relaxed clause' })).toBeTruthy();
  const table = screen.getByRole('table', {
    name: 'lone d.copies'
  }) as HTMLTableElement;
  expect(
    [...table.rows].map((row) => [...row.cells].map((c) => c.textContent))
  ).toEqual([
    ['d', 'd.copies'],
    ['inventory/Disk$0', 'inventory/Replica$4\ninventory/Replica$5'],
    ['inventory/Disk$1', 'inventory/Replica$2\ninventory/Replica$3']
  ]);
  expect(screen.queryByText('Next')).toBeNull();
  const disk = screen.getByText('inventory/Disk$1');
  fireEvent.click(disk);
  expect(table.rows[2].classList.contains('cf-selected')).toBe(true);
  fireEvent.click(disk);
  expect(table.querySelector('.cf-selected')).toBeNull();
  expect(requests).toHaveLength(1);
});

it('preserves empty sets and negations across relaxed clauses', () => {
  const { receive } = setup();
  receive('2', {
    originalId: '1',
    violations: [
      {
        formula: rules[0],
        cases: [
          {
            bindings: [{ variable: 'r', atom: 'Replica0' }],
            evaluations: [
              { expression: 'copies.r', value: [], multiplicity: 'some' }
            ]
          }
        ]
      },
      {
        formula: { ...rules[1], text: 'not lone d.copies' },
        cases: [
          {
            bindings: [{ variable: 'd', atom: 'Disk0' }],
            evaluations: [
              {
                expression: 'd.copies',
                value: [['Replica1']],
                multiplicity: 'lone'
              }
            ]
          }
        ]
      }
    ]
  });
  expect(screen.getByRole('heading', { name: 'Relaxed clauses' })).toBeTruthy();
  expect(screen.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(
    ['r', 'copies.r', 'd', 'd.copies']
  );
  expect(
    Array.from(document.querySelectorAll('.cf-rule pre'), (c) => c.textContent)
  ).toEqual(['some copies.r', 'not lone d.copies']);
  expect(screen.getByRole('cell', { name: 'none' })).toBeTruthy();
});

it('keeps all assignments and expressions when cases do not share columns', () => {
  const { receive } = setup();
  receive('2', {
    originalId: '1',
    violations: [
      {
        formula: { ...rules[1], text: 'd != e and #d.copies < 2' },
        cases: [
          {
            bindings: [
              { variable: 'd', atom: 'Disk0' },
              { variable: 'e', atom: 'Disk0' }
            ],
            evaluations: [
              { expression: 'd != e', value: false },
              { expression: '#d.copies', value: 2 }
            ]
          }
        ]
      }
    ]
  });
  expect(screen.queryByRole('table')).toBeNull();
  const text = document.querySelector('.cf-binding')?.textContent;
  expect(text).toContain('d = Disk0, e = Disk0');
  expect(text).toContain('d != e = false');
  expect(text).toContain('#d.copies = 2');
});

it.each([{ keep: undefined }, { keep: [1, 0] }])(
  'keeps failed selections with provider keep = %p',
  ({ keep }) => {
    const { receive, requests } = setup();
    receive('2', witness([[1]], 1));
    fireEvent.click(screen.getByText('Rules'));
    fireEvent.click(screen.getByText('Keep all'));
    fireEvent.click(screen.getByText('Find counterfactual'));
    receive('3', { originalId: '1', reason: 'fixed-unsat', keep });
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map((b) => b.checked)).toEqual([true, true]);
    fireEvent.click(boxes[0]);
    fireEvent.click(screen.getByText('Find counterfactual'));
    expect(requests[2].context).toMatchObject({
      keep: [1],
      previous: [],
      originalId: '1'
    });
  }
);

it('focuses a clause or binding without a solver request and restores focus with history', () => {
  const { receive, requests, store } = setup();
  const cases = Array.from({ length: 4 }, (_, i) => ({
    bindings: [{ variable: 'd', atom: 'Disk' + i }],
    evaluations: [
      {
        expression: 'd.copies',
        value: Array.from({ length: 9 }, (_, j) => ['R' + j])
      }
    ]
  }));
  receive('2', {
    originalId: '1',
    previous: [[0, 1]],
    more: 'available',
    violations: [
      { formula: rules[0], cases },
      { formula: rules[1], cases: cases.slice(0, 1) }
    ]
  });
  const focus = () => store.getState().data.evidenceFocus;
  fireEvent.click(screen.getByRole('button', { name: /Highlight clause 2/ }));
  expect(focus()['2']).toEqual({ clause: 1 });
  fireEvent.click(screen.getByText('Show all 4 bindings'));
  fireEvent.click(screen.getByRole('button', { name: /Highlight binding 3/ }));
  expect(focus()['2']).toEqual({ clause: 0, binding: 2 });
  fireEvent.click(screen.getAllByText('Show all 9 tuples')[0]);
  expect(screen.getByText(/R8$/)).toBeTruthy();
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByText('Next'));
  receive('3', witness([[0, 1], [0]], 0));
  expect(screen.queryByText('Show all evidence')).toBeNull();
  fireEvent.click(screen.getByText('Previous'));
  expect(
    screen
      .getByRole('button', { name: /Highlight binding 3/ })
      .getAttribute('aria-pressed')
  ).toBe('true');
  fireEvent.click(screen.getByText('Show all evidence'));
  expect(focus()['2']).toBeUndefined();
  expect(requests).toHaveLength(2);
});

it('updates each projection independently and keeps the previous positions and field styles', async () => {
  const { receive, store, requests } = setup();
  const cases = ['D0', 'D1'].map((atom) => ({
    bindings: [{ variable: 'd', atom }],
    evaluations: [
      {
        expression: 'd.copies',
        value: [['R']],
        relation: 'copies',
        tuples: [[atom, 'R']]
      }
    ]
  }));
  const report = {
    originalId: '1',
    violations: [{ formula: rules[1], cases }]
  };
  receive('2', report);
  const datum = { ...base, id: '2', nearMiss: report };
  function projection(id: string, zoom: number) {
    const graph = document.createElement('webcola-cnd-graph');
    const graphRef = { current: graph };
    const state = {
      positions: [{ id, x: 50, y: 60 }],
      transform: { k: zoom, x: 5, y: 20 }
    };
    const layout = {
      edges: [
        {
          source: { id },
          target: { id: 'R' },
          relationName: 'copies',
          highlight: 'blue'
        }
      ]
    };
    const draws: string[] = [];
    const nodes: string[][] = [];
    graph.getLayoutState = () => state;
    graph.renderLayout = async (layout, options) => {
      if (draws.length) expect(options?.priorPositions).toEqual(state);
      draws.push(layout.edges[0].highlight);
    };
    graph.highlightNodes = (atoms) => {
      nodes.push(atoms);
      return true;
    };
    const fail = (msg: string) => {
      throw Error(msg);
    };
    function Projection() {
      const draw = useEvidenceRenderer(datum, graphRef, fail);
      useEffect(() => {
        void draw(layout);
      }, [draw]);
      return null;
    }
    return { Projection, draws, nodes, layout };
  }
  const a = projection('D0', 1),
    b = projection('D1', 2);
  render(
    <Provider store={store}>
      <a.Projection />
      <b.Projection />
    </Provider>
  );
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: /Highlight binding 1/ })
    );
  });
  expect(a.draws).toEqual(['#e09b24']);
  expect(b.draws).toEqual(['#e09b24', 'blue']);
  expect(a.nodes.at(-1)).toEqual(['D0', 'R']);
  await act(async () => {
    fireEvent.click(screen.getByText('Show all evidence'));
  });
  expect(b.draws).toEqual(['#e09b24', 'blue', '#e09b24']);
  expect(b.nodes.at(-1)).toEqual(['D0', 'R', 'D1']);
  expect(b.layout.edges[0].highlight).toBe('blue');
  expect(requests).toHaveLength(1);
});
