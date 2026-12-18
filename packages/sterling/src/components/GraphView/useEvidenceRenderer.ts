import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react';
import type { Datum } from '@/sterling-connection';
import { useSterlingSelector } from '../../state/hooks';
import { diagramEvidence } from './nearMissEvidence';

type Graph = HTMLElementTagNameMap['webcola-cnd-graph'];
type Options = Parameters<Graph['renderLayout']>[1];
type Layout = {
  edges: {
    relationName: string;
    source: { id: string };
    target: { id: string };
  }[];
};

// Each projection has its own layout and viewport. Only the selected binding
// is shared. Keep the original edge styles so switching focus is reversible.
export function useEvidenceRenderer(
  datum: Datum,
  graphRef: RefObject<Graph>,
  setError: (error: string) => void
) {
  const focus = useSterlingSelector((s) => s.data.evidenceFocus[datum.id]);
  const violations = datum.nearMiss?.violations;
  const evidence = useMemo(
    () => violations && diagramEvidence(violations, focus),
    [violations, focus]
  );
  const current = useRef(evidence);
  current.current = evidence;
  const rendered = useRef<{
    graph: Graph;
    layout: Layout;
    violations: typeof violations;
    evidence: typeof evidence;
    marked: Set<number>;
  }>();

  const draw = useCallback(
    async (layout: Layout, options?: Options, refresh = false) => {
      const graph = graphRef.current;
      if (!graph) return;
      const selection = current.current;
      if (!selection) {
        rendered.current = undefined;
        return graph.renderLayout(layout, options);
      }
      const marked = new Set<number>();
      layout.edges.forEach(({ relationName, source, target }, i) => {
        if (selection.matches(relationName, source.id, target.id))
          marked.add(i);
      });
      const previous = rendered.current;
      const frame = { graph, layout, violations, evidence: selection, marked };
      rendered.current = frame;
      // Node-only changes can be made in place. To change edge underlays,
      // ask Core to draw the saved layout with the current positions and zoom.
      if (
        !refresh ||
        !previous ||
        marked.size !== previous.marked.size ||
        [...marked].some((i) => !previous.marked.has(i))
      ) {
        const edges = layout.edges.map((edge, i) =>
          marked.has(i) ? { ...edge, highlight: '#e09b24' } : edge
        );
        await graph.renderLayout({ ...layout, edges }, options);
      }
      if (rendered.current !== frame || graphRef.current !== graph) return;
      graph.clearNodeHighlights?.();
      if (selection.atoms.length) graph.highlightNodes?.(selection.atoms);
    },
    [graphRef, violations]
  );

  useEffect(() => {
    const frame = rendered.current;
    if (
      !frame ||
      frame.violations !== violations ||
      !evidence ||
      frame.evidence === evidence ||
      frame.graph !== graphRef.current
    )
      return;
    draw(
      frame.layout,
      { priorPositions: frame.graph.getLayoutState?.() },
      true
    ).catch((error) => setError(String(error)));
  }, [draw, evidence, graphRef, setError, violations]);

  return draw;
}
