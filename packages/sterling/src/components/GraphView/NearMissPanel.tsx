import { useEffect, useRef, useState } from 'react';
import {
  buttonClicked,
  type Datum,
  type NearMissFormula
} from '@/sterling-connection';
import {
  activeDatumSet,
  failedSearchCleared
} from '../../state/data/dataSlice';
import { useSterlingDispatch, useSterlingSelector } from '../../state/hooks';
import {
  selectData,
  selectIsConnected,
  selectMainView,
  selectProviderName
} from '../../state/selectors';
import {
  type BindingCase,
  type ClauseRow,
  clauseRows,
  formatValue,
  sameRules,
  sourceLocation
} from './nearMissEvidence';
import './NearMissPanel.css';

function Clause({ rule }: { rule: NearMissFormula }) {
  const location = sourceLocation(rule);
  return (
    <div className='cf-clause'>
      <code>{rule.text}</code>
      {(rule.signature || rule.predicate || location) && (
        <span className='cf-source'>
          {rule.signature && <code>sig {rule.signature}</code>}
          {rule.predicate && <code>pred {rule.predicate}</code>}
          {location && (
            <span className='cf-location' title={rule.file || undefined}>
              {location}
            </span>
          )}
        </span>
      )}
    </div>
  );
}

function Evaluation({ item }: { item: BindingCase['evaluations'][number] }) {
  const [expanded, setExpanded] = useState(false);
  const { text, omitted } = formatValue(item.value, expanded);
  return (
    <span>
      <code>
        {item.expression} = {text}
      </code>
      {Array.isArray(item.value) && (expanded || omitted > 0) && (
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded
            ? 'Show fewer tuples'
            : `Show all ${item.value.length} tuples`}
        </button>
      )}
    </span>
  );
}

function Bindings({ cases }: { cases: BindingCase[] }) {
  const [all, setAll] = useState(false);
  const long = cases.length > 3;
  return (
    <>
      <div className='cf-values'>
        <span className='cf-values-label'>Instance values</span>
        {(long && !all ? cases.slice(0, 1) : cases).map(
          ({ bindings, evaluations }, i) => (
            <div className='cf-binding' key={i}>
              {bindings.map(({ variable, atom }, j) => (
                <code key={j}>
                  {variable} = {atom}
                </code>
              ))}
              {evaluations.map((item, j) => {
                // Alloy can also evaluate a bound variable as a singleton relation.
                const value = item.value;
                if (
                  Array.isArray(value) &&
                  value.length === 1 &&
                  value[0].length === 1 &&
                  bindings.some(
                    (b) =>
                      b.variable === item.expression && b.atom === value[0][0]
                  )
                )
                  return null;
                return <Evaluation item={item} key={j} />;
              })}
            </div>
          )
        )}
      </div>
      {long && (
        <button aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer bindings' : `Show all ${cases.length} bindings`}
        </button>
      )}
    </>
  );
}

interface RowProps {
  row: ClauseRow;
  hasInstance: boolean;
  canRequire: boolean;
  checked: boolean;
  disabled: boolean;
  toggle: (index: number) => void;
}

function Row({
  row,
  hasInstance,
  canRequire,
  checked,
  disabled,
  toggle
}: RowProps) {
  const { rule, index, violation } = row;
  const [open, setOpen] = useState(true);
  const cases = violation?.cases.filter(
    (c) => c.bindings.length || c.evaluations.length
  );
  return (
    <>
      <tr className='cf-row'>
        <th scope='row'>
          <Clause rule={rule} />
        </th>
        {hasInstance && (
          <td>
            {cases?.length ? (
              <button
                className='cf-disclosure'
                aria-expanded={open}
                aria-label={`Relaxed, ${open ? 'hide' : 'show'} bindings for ${
                  rule.text
                }`}
                onClick={() => setOpen(!open)}
              >
                Relaxed
              </button>
            ) : violation ? (
              <strong>Relaxed</strong>
            ) : (
              <span className='cf-muted'>Holds</span>
            )}
          </td>
        )}
        {canRequire && (
          <td className='cf-require'>
            {index !== undefined && (
              <label>
                <input
                  type='checkbox'
                  aria-label={`Require ${rule.text}`}
                  title='Require this clause in the next search'
                  disabled={disabled}
                  checked={checked}
                  onChange={() => toggle(index)}
                />
              </label>
            )}
          </td>
        )}
      </tr>
      {open && !!cases?.length && (
        <tr>
          <td className='cf-bindings' colSpan={canRequire ? 3 : 2}>
            <Bindings cases={cases} />
          </td>
        </tr>
      )}
    </>
  );
}

export function NearMissPanel({ datum }: { datum: Datum }) {
  const dispatch = useSterlingDispatch();
  const connected = useSterlingSelector(selectIsConnected);
  const provider = useSterlingSelector(selectProviderName);
  const view = useSterlingSelector(selectMainView);
  const history = useSterlingSelector(selectData);
  const report = datum.nearMiss;
  const originalId = report?.originalId ?? datum.id;
  const original = history.find((d) => d.id === originalId);
  const options = original?.nearMissOptions;
  const waiting = useSterlingSelector((s) => !!s.data.searches[originalId]);
  const parents = useSterlingSelector((s) => s.data.previousWitness);
  const results = history.filter((d) => d.nearMiss?.originalId === originalId);
  const previous = results.find((d) => d.id === parents[datum.id]);
  const next = results.find(
    (d) => d.nearMiss?.violations && parents[d.id] === datum.id
  );
  const violations = report?.violations;
  const pins = report?.keep ?? [];
  const failure = useSterlingSelector((s) => s.data.failedSearches[datum.id]);
  const [keep, setKeep] = useState<number[]>(failure ?? pins);
  const [filter, setFilter] = useState('');
  const [relaxedOnly, setRelaxedOnly] = useState(false);
  const started = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [datum.id]);
  const error = datum.diagnosticError;
  const auto = !report && !results.length && !!options?.rules.length && !error;

  function search(ids: number[], prior: number[][] = []) {
    dispatch(
      buttonClicked({
        id: datum.id,
        onClick: 'near-miss',
        context: {
          generatorName: datum.generatorName,
          originalId,
          keep: ids,
          previous: prior
        }
      })
    );
  }

  // Only a fresh UNSAT command starts a search. StrictMode replays effects.
  useEffect(() => {
    if (auto && connected && !waiting && !started.current) {
      started.current = true;
      search([]);
    }
  }, [auto, connected, waiting]);

  function show(id: string) {
    dispatch(activeDatumSet(id));
  }

  if (auto && connected && (waiting || !started.current)) {
    return (
      <div className='cf-panel cf-loading' role='status'>
        Finding a counterfactual…
      </div>
    );
  }
  if (!violations && !options) {
    return (
      <p role='alert'>Original search unavailable. Run the command again.</p>
    );
  }
  const alert = !connected ? `Disconnected from ${provider}.` : error;
  const rows = clauseRows(
    options?.rules ?? [],
    violations,
    report?.violations && report.previous,
    previous?.nearMiss?.violations && previous.nearMiss.previous
  );
  const term = filter.trim().toLowerCase();
  const matches = rows.filter(
    ({ rule, violation }) =>
      (!relaxedOnly || !!violation) &&
      (!term ||
        [
          rule.predicate,
          rule.signature,
          rule.file,
          sourceLocation(rule),
          rule.text
        ].some((field) => field && field.toLowerCase().includes(term)))
  );
  const changed = !sameRules(keep, pins);
  const failed = failure
    ? sameRules(keep, failure)
    : report?.reason && !changed;
  const canRequire = !!options?.rules.length;
  const cached = results.find(
    (d) =>
      d.nearMiss?.violations &&
      d.nearMiss.previous?.length === 1 &&
      sameRules(d.nearMiss.keep ?? [], keep)
  );
  const position = report?.violations ? report.previous?.length || 1 : 0;
  const last = results.find(
    ({ nearMiss }) =>
      nearMiss?.violations &&
      nearMiss.more === 'exhausted' &&
      sameRules(nearMiss.keep ?? [], pins)
  )?.nearMiss;
  const total = last?.violations ? last.previous?.length : undefined;
  const navigate =
    report?.violations &&
    (previous || next || report.more === 'available' || position > 1);
  const core = original?.core;
  return (
    <section
      className='cf-panel'
      aria-label='Counterfactual'
      aria-busy={waiting}
    >
      <div className='cf-bar'>
        <h2 ref={heading} tabIndex={-1} aria-live='polite'>
          Counterfactual{navigate ? ` ${position}` : ''}
          {navigate && total && total > 1 ? ` of ${total}` : null}
        </h2>
        {navigate && report?.violations && (
          <div className='cf-navigation'>
            <button
              aria-label='Previous counterfactual'
              disabled={waiting || changed || !previous}
              onClick={() => previous && show(previous.id)}
            >
              Previous
            </button>
            <button
              aria-label='Next counterfactual'
              disabled={
                waiting ||
                changed ||
                (!next && (!connected || report.more !== 'available'))
              }
              onClick={() =>
                next ? show(next.id) : search(pins, report.previous)
              }
            >
              {waiting && !changed ? 'Searching…' : 'Next'}
            </button>
          </div>
        )}
      </div>
      {alert && <p role='alert'>{alert}</p>}
      {view === 'EditView' && violations && (
        <p className='cf-muted'>
          Clauses refer to the unedited counterfactual.
        </p>
      )}
      {rows.length > 5 && (
        <div className='cf-filter'>
          <input
            type='search'
            aria-label='Filter clauses'
            placeholder='Filter by source or expression'
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {violations && (
            <button
              aria-pressed={relaxedOnly}
              onClick={() => setRelaxedOnly(!relaxedOnly)}
            >
              {relaxedOnly ? 'All clauses' : 'Relaxed only'}
            </button>
          )}
          {canRequire && (
            <button
              disabled={waiting || !keep.length}
              onClick={() => setKeep([])}
            >
              Clear all
            </button>
          )}
        </div>
      )}
      {rows.length === 0 ? (
        <p>No clauses can be relaxed for this command.</p>
      ) : (
        <table className='cf-clauses' aria-label='Clauses'>
          <thead>
            <tr>
              <th scope='col'>Clause</th>
              {violations && (
                <th scope='col' className='cf-result'>
                  This instance
                </th>
              )}
              {canRequire && (
                <th
                  scope='col'
                  className='cf-require'
                  title='Require in the next search'
                >
                  Require
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {matches.map((row) => (
              <Row
                key={row.index ?? `reported-${rows.indexOf(row)}`}
                row={row}
                hasInstance={!!violations}
                canRequire={canRequire}
                disabled={waiting}
                checked={row.index !== undefined && keep.includes(row.index)}
                toggle={(index) =>
                  setKeep(
                    keep.includes(index)
                      ? keep.filter((i) => i !== index)
                      : [...keep, index]
                  )
                }
              />
            ))}
          </tbody>
        </table>
      )}
      {!!rows.length && !matches.length && <p>No matching clauses.</p>}
      {canRequire && (
        <div className='cf-submit'>
          {failed && (
            <p role='status'>
              {violations
                ? 'No counterfactual satisfies these requirements. The previous instance is still shown.'
                : pins.length
                ? 'No counterfactual satisfies these requirements.'
                : 'The fixed requirements are inconsistent in this scope.'}
            </p>
          )}
          <div className='cf-actions'>
            {changed && (
              <button
                disabled={waiting}
                onClick={() => {
                  setKeep(pins);
                  dispatch(failedSearchCleared(datum.id));
                }}
              >
                Reset
              </button>
            )}
            <button
              className='cf-primary'
              disabled={
                waiting ||
                !!failed ||
                (!!violations && !changed) ||
                (!connected && !cached)
              }
              onClick={() => (cached ? show(cached.id) : search(keep))}
            >
              {waiting && (changed || !violations)
                ? 'Searching…'
                : 'Find counterfactual'}
            </button>
          </div>
        </div>
      )}
      {options && options.fixed.length > 0 && (
        <details>
          <summary>Fixed requirements ({options.fixed.length})</summary>
          {options.fixed.map((rule, i) => (
            <Clause rule={rule} key={i} />
          ))}
        </details>
      )}
      {core && core.length > 0 && (
        <details>
          <summary>UNSAT core</summary>
          {core.map((rule, i) => (
            <code key={i}>{rule}</code>
          ))}
        </details>
      )}
    </section>
  );
}
