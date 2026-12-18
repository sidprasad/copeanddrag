import { PaneTitle } from '@/sterling-ui';
import { useSterlingSelector } from '../../../../state/hooks';
import {
  selectActiveDatum,
  selectEvaluationState,
  selectDatumIsStateful,
  selectDatumIsStatefulProjected
} from '../../../../state/selectors';
import { EvaluatorExpressions } from './EvaluatorExpressions';
import { EvaluatorInput } from './EvaluatorInput';

const EvaluatorDrawer = () => {
  const datum = useSterlingSelector(selectActiveDatum);
  const isTemporal = useSterlingSelector((state) =>
    datum
      ? selectDatumIsStateful(state, datum) ||
        selectDatumIsStatefulProjected(state, datum)
      : false
  );

  const state = useSterlingSelector(s => datum && selectEvaluationState(s, datum));
  if (!datum) return null;
  return (
    <div className='absolute inset-0 flex flex-col'>
      {state !== undefined ? (
        <div role="status" className="px-3 pt-2 text-xs text-ink-muted">Evaluating at state {state}</div>
      ) : isTemporal && <TemporalEvaluatorNotice />}
      <EvaluatorInput datum={datum} />
      <EvaluatorExpressions datum={datum} />
    </div>
  );
};

const TemporalEvaluatorNotice = () => {
  return (
    <div className='mx-2 mt-2 rounded-md border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning'>
      Temporal mode: evaluator expressions run with respect to the first
      state, not the currently displayed state.
    </div>
  );
};

const EvaluatorDrawerHeader = () => {
  return (
    <div className='flex items-center px-2 space-x-2'>
      <PaneTitle>Evaluator</PaneTitle>
    </div>
  );
};

export { EvaluatorDrawer, EvaluatorDrawerHeader };
