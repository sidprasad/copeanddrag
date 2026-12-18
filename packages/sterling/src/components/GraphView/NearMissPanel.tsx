import { useEffect, useRef, useState } from 'react';
import {
  FiChevronLeft,
  FiChevronRight,
  FiCrosshair,
  FiSliders
} from 'react-icons/fi';
import {
  buttonClicked,
  type Datum,
  type NearMissFormula,
  type NearMissViolation
} from '@/sterling-connection';
import type { EvidenceFocus } from '../../state/data/data';
import { activeDatumSet, evidenceFocused } from '../../state/data/dataSlice';
import { useSterlingDispatch, useSterlingSelector } from '../../state/hooks';
import {
  selectData,
  selectIsConnected,
  selectMainView,
  selectProviderName
} from '../../state/selectors';
import { CounterfactualCode as Code } from './CounterfactualCode';
import {
  type BindingCase,
  formatValue,
  hasDiagramEvidence,
  sourceLocation
} from './nearMissEvidence';
import './NearMissPanel.css';

function Source({ rule }: { rule: NearMissFormula }) {
  const location = sourceLocation(rule);
  return (
    <span className='cf-source'>
      {rule.signature && <code>sig {rule.signature}</code>}
      {rule.predicate && <code>pred {rule.predicate}</code>}
      {location && <span title={rule.file || undefined}>{location}</span>}
    </span>
  );
}

// A provider can also report the operand of a negated expression. Only
// annotate a multiplicity when the value actually violates it.
function mismatch(kind?: string, size?: number) {
  if (size === undefined) return;
  if (kind === 'lone' && size > 1) return 'At most 1';
  if (kind === 'some' && size === 0) return 'At least 1';
  if (kind === 'one' && size !== 1) return 'Exactly 1';
  if (kind === 'no' && size > 0) return 'Exactly 0';
}

function Evaluation({ item }: { item: BindingCase['evaluations'][number] }) {
  const [expanded, setExpanded] = useState(false);
  const { text, omitted } = formatValue(item.value, expanded);
  const total = Array.isArray(item.value) ? item.value.length : undefined;
  const expected = mismatch(item.multiplicity, total);
  return (
    <div>
      <Code text={item.expression} /> {omitted ? 'includes' : '='}{' '}
      <Code text={text} />
      {(expanded || omitted > 0) && (
        <button
          className='cf-link'
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? 'Show fewer' : `Show all ${total} tuples`}
        </button>
      )}
      {expected && (
        <span className='cf-count'>
          {expected} · {total} found
        </span>
      )}
    </div>
  );
}

interface EvidenceProps {
  violation: NearMissViolation;
  clause: number;
  multiple: boolean;
  focus?: EvidenceFocus;
  select?: (focus?: EvidenceFocus) => void;
}

function Evidence({
  violation,
  clause,
  multiple,
  focus,
  select
}: EvidenceProps) {
  const { formula, cases } = violation;
  const selected = focus?.clause === clause;
  const whole = selected && focus.binding === undefined;
  const [expanded, setExpanded] = useState(false);
  const long = cases.length > 3;
  const open = expanded || (selected && (focus.binding ?? 0) > 0);
  const canFocus = select && multiple && cases.some(hasDiagramEvidence);

  return (
    <article className='cf-rule'>
      <Source rule={formula} />
      {canFocus ? (
        <button
          className='cf-target cf-code-block'
          aria-pressed={whole}
          aria-label={`Highlight clause ${clause + 1}, ${formula.text}`}
          title={
            whole ? 'Show all evidence' : 'Highlight this clause in the diagram'
          }
          onClick={() => select(whole ? undefined : { clause })}
        >
          <Code text={formula.text} />
          <FiCrosshair aria-hidden='true' />
        </button>
      ) : (
        <Code text={formula.text} block />
      )}
      {(long && !open ? cases.slice(0, 1) : cases).map((example, binding) => {
        const active = selected && focus.binding === binding;
        const label = example.bindings
          .map((b) => `${b.variable} = ${b.atom}`)
          .join(', ');
        return (
          <div className='cf-binding' key={binding}>
            {select && cases.length > 1 && hasDiagramEvidence(example) ? (
              <button
                className='cf-target'
                aria-pressed={active}
                aria-label={`Highlight binding ${binding + 1} of clause ${
                  clause + 1
                }, ${label}`}
                title={
                  active
                    ? 'Show all evidence'
                    : 'Highlight this binding in the diagram'
                }
                onClick={() => select(active ? undefined : { clause, binding })}
              >
                <code className='cf-atoms'>
                  {label || `Case ${binding + 1}`}
                </code>
                <FiCrosshair aria-hidden='true' />
              </button>
            ) : (
              label && <code className='cf-atoms'>{label}</code>
            )}
            {example.evaluations.map((e, i) => (
              <Evaluation item={e} key={i} />
            ))}
          </div>
        );
      })}
      {long && (
        <button
          className='cf-link'
          aria-expanded={open}
          onClick={() => {
            if (selected && (focus.binding ?? 0) > 0) select?.();
            setExpanded(!open);
          }}
        >
          {open ? 'Show fewer bindings' : `Show all ${cases.length} bindings`}
        </button>
      )}
    </article>
  );
}

function sameRules(a: number[], b: number[]) {
  return a.length === b.length && a.every((i) => b.includes(i));
}

export function NearMissPanel({ datum }: { datum: Datum }) {
  const dispatch = useSterlingDispatch();
  const connected = useSterlingSelector(selectIsConnected);
  const provider = useSterlingSelector(selectProviderName);
  const view = useSterlingSelector(selectMainView);
  const focus = useSterlingSelector((s) => s.data.evidenceFocus[datum.id]);
  const select =
    view === 'GraphView'
      ? (value?: EvidenceFocus) =>
          dispatch(evidenceFocused({ id: datum.id, focus: value }))
      : undefined;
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
  const pins = report?.keep ?? [];
  const violations = report?.violations;
  const [editing, setEditing] = useState(!violations);
  const [keep, setKeep] = useState(pins);
  const [filter, setFilter] = useState('');
  const started = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // Avoid stealing focus from a user who switched to another control.
    if (document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [datum.id, editing]);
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
    setEditing(false);
    dispatch(activeDatumSet(id));
  }

  const alert = !connected ? `Disconnected from ${provider}.` : error;
  if (auto && connected && (waiting || !started.current)) {
    return (
      <div className='cf-panel cf-loading' role='status'>
        Finding a counterfactual…
      </div>
    );
  }

  if (editing && options) {
    const term = filter.trim().toLowerCase();
    const matches = options.rules
      .map((rule, index) => ({ rule, index }))
      .filter(
        ({ rule }) =>
          !term ||
          [
            rule.predicate,
            rule.signature,
            rule.file,
            sourceLocation(rule),
            rule.text
          ].some((field) => field && field.toLowerCase().includes(term))
      );
    const failed = report?.reason === 'fixed-unsat' && sameRules(keep, pins);
    const cached = results.find(
      (d) =>
        d.nearMiss?.violations &&
        d.nearMiss.previous?.length === 1 &&
        sameRules(d.nearMiss.keep ?? [], keep)
    );
    const core = original?.core;
    return (
      <section
        className='cf-panel cf-selection'
        aria-label='Rules to keep'
        aria-busy={waiting}
      >
        <div className='cf-bar'>
          <h2 ref={heading} tabIndex={-1}>
            Rules to keep
          </h2>
          {violations && (
            <button disabled={waiting} onClick={() => setEditing(false)}>
              Cancel
            </button>
          )}
          {!violations && previous && (
            <button disabled={waiting} onClick={() => show(previous.id)}>
              Back to diagram
            </button>
          )}
          {options.rules.length > 0 && (
            <button
              className='cf-primary'
              disabled={waiting || failed || (!connected && !cached)}
              onClick={() => (cached ? show(cached.id) : search(keep))}
            >
              {waiting ? 'Searching…' : 'Find counterfactual'}
            </button>
          )}
        </div>
        {alert && <p role='alert'>{alert}</p>}
        {failed && (
          <p role='status' className='cf-failure'>
            {pins.length
              ? 'No instance satisfies the selected rules. Uncheck a rule to try again.'
              : 'The fixed requirements alone are inconsistent in this scope.'}
          </p>
        )}
        {!options.rules.length ? (
          <p>No rules can be relaxed for this command.</p>
        ) : (
          <>
            <p>Checked rules must hold. Unchecked rules may be relaxed.</p>
            {options.rules.length > 5 && (
              <input
                type='search'
                aria-label='Filter rules'
                placeholder='Filter by source or expression'
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            )}
            <div className='cf-controls'>
              <span role='status'>
                {keep.length} of {options.rules.length} kept
              </span>
              <button
                disabled={
                  waiting || matches.every((m) => keep.includes(m.index))
                }
                onClick={() =>
                  setKeep([
                    ...new Set([...keep, ...matches.map((m) => m.index)])
                  ])
                }
              >
                {term ? 'Keep matches' : 'Keep all'}
              </button>
              <button
                disabled={waiting || !keep.length}
                onClick={() => setKeep([])}
              >
                Clear all
              </button>
            </div>
            {!matches.length && <p>No matching rules.</p>}
            {matches.map(({ rule, index }) => (
              <label className='cf-keep-rule' key={index}>
                <input
                  type='checkbox'
                  disabled={waiting}
                  checked={keep.includes(index)}
                  onChange={(e) =>
                    setKeep(
                      e.target.checked
                        ? [...keep, index]
                        : keep.filter((i) => i !== index)
                    )
                  }
                />
                <span>
                  <Source rule={rule} />
                  <Code text={rule.text} />
                </span>
              </label>
            ))}
          </>
        )}
        {options.fixed.length > 0 && (
          <details>
            <summary>Fixed requirements ({options.fixed.length})</summary>
            {options.fixed.map((rule, i) => (
              <div key={i}>
                <Source rule={rule} />
                <Code text={rule.text} block />
              </div>
            ))}
          </details>
        )}
        {core && core.length > 0 && (
          <details>
            <summary>UNSAT core</summary>
            {core.map((rule, i) => (
              <Code key={i} text={rule} block />
            ))}
          </details>
        )}
      </section>
    );
  }

  if (!violations)
    return (
      <p role='alert'>Original search unavailable. Run the command again.</p>
    );
  const last = report.more === 'exhausted';
  return (
    <section
      className='cf-panel cf-witness'
      aria-label='Counterfactual'
      aria-busy={waiting}
    >
      <div className='cf-bar'>
        <h2 ref={heading} tabIndex={-1} aria-live='polite'>
          Counterfactual {report.previous?.length || 1}
        </h2>
        {options && (
          <button
            disabled={waiting}
            onClick={() => {
              setKeep(pins);
              setFilter('');
              setEditing(true);
            }}
          >
            <FiSliders aria-hidden='true' /> Rules
            {pins.length > 0 && ` (${pins.length} kept)`}
          </button>
        )}
        <div className='cf-navigation'>
          <button
            aria-label='Previous counterfactual'
            disabled={waiting || !previous}
            onClick={() => previous && show(previous.id)}
          >
            <FiChevronLeft aria-hidden='true' /> Previous
          </button>
          <button
            aria-label='Next counterfactual'
            disabled={
              waiting || (!next && (!connected || report.more !== 'available'))
            }
            onClick={() =>
              next ? show(next.id) : search(pins, report.previous)
            }
          >
            {waiting ? 'Searching…' : 'Next'}{' '}
            <FiChevronRight aria-hidden='true' />
          </button>
          {last && <span role='status'>No more rule sets</span>}
        </div>
      </div>
      {alert && <p role='alert'>{alert}</p>}
      {view === 'EditView' && (
        <p className='cf-muted'>Evidence from the unedited counterfactual</p>
      )}
      <div className='cf-evidence-heading'>
        <h3>
          {violations.length === 1
            ? 'Relaxed clause'
            : `${violations.length} relaxed clauses`}
        </h3>
        {select && focus && (
          <button className='cf-link' onClick={() => select()}>
            Show all evidence
          </button>
        )}
      </div>
      {violations.map((v, i) => (
        <Evidence
          key={i}
          violation={v}
          clause={i}
          multiple={violations.length > 1}
          focus={select ? focus : undefined}
          select={select}
        />
      ))}
    </section>
  );
}
