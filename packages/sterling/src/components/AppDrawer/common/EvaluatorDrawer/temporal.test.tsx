/**
 * @jest-environment jsdom
 * @jest-environment-options {"customExportConditions":["node","node-addons"]}
 */
import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import {
  dataReceived,
  metaReceived,
  evalRequested,
  buttonClicked
} from '@/sterling-connection';
import data from '../../../../state/data/dataSlice';
import evaluator from '../../../../state/evaluator/evaluatorSlice';
import provider from '../../../../state/provider/providerSlice';
import { selectHostName } from '../../../../state/selectors';
import { ViewHeaderButton } from '../../../common/ViewHeaderButton';
import { EvaluatorDrawer } from './EvaluatorDrawer';

function setup(alloy: boolean, trace: boolean) {
  const requests: unknown[] = [];
  const record: Middleware = () => (next) => (action) => {
    if (evalRequested.match(action) || buttonClicked.match(action))
      requests.push(action.payload);
    return next(action);
  };
  const graphs = () => ({ timeByDatumId: { d: 1 }, themeByGeneratorName: {} });
  const store = configureStore({
    reducer: { data, evaluator, provider, graphs },
    middleware: [record]
  });
  store.dispatch(
    metaReceived(
      alloy
        ? { name: 'Host', evaluator: 'alloy', features: ['embedded'] }
        : { name: 'Forge' }
    )
  );
  store.dispatch(
    dataReceived({
      enter: [
        {
          id: 'd',
          generatorName: 'run',
          data: '',
          format: 'alloy',
          evaluator: true,
          parsed: trace
            ? { instances: [{}, {}], loopBack: 0 }
            : { instances: [{}] }
        }
      ]
    })
  );
  render(
    <Provider store={store}>
      <EvaluatorDrawer />
      <ViewHeaderButton
        datumId='d'
        generatorId='run'
        button={{ text: 'Fork here', onClick: 'fork' }}
      />
    </Provider>
  );
  const expression = screen.getByLabelText('Expression') as HTMLInputElement;
  fireEvent.change(expression, { target: { value: 'some link' } });
  fireEvent.submit(expression.form!);
  return { requests, store };
}

it('sends and labels the selected Alloy trace state for evaluation and forks', () => {
  const { requests, store } = setup(true, true);
  expect(
    selectHostName(store.getState() as Parameters<typeof selectHostName>[0])
  ).toBe('Host');
  expect(screen.getByText('State 1')).toBeTruthy();
  fireEvent.click(screen.getByText('Fork here'));
  expect(requests).toEqual([
    { id: '0', datumId: 'd', expression: 'some link', state: 1 },
    {
      id: 'd',
      onClick: 'fork',
      context: { id: 'd', generatorName: 'run', state: 1 }
    }
  ]);
});

it('keeps the first-state warning for a legacy trace evaluator', () => {
  const { requests } = setup(false, true);
  expect(screen.getByText(/first state/)).toBeTruthy();
  expect(requests[0]).not.toHaveProperty('state');
});

it('omits state for an ordinary instance', () => {
  const { requests } = setup(true, false);
  expect(requests[0]).not.toHaveProperty('state');
  expect(screen.queryByText(/Evaluating at state/)).toBeNull();
});
