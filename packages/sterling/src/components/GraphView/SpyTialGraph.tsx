import { useEvidenceRenderer } from './useEvidenceRenderer';
import { DatumParsed } from '@/sterling-connection';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { parseCndFile, type CndProjection, type SequencePolicyName } from '../../utils/cndPreParser';
import { getSpytialCore, hasSpytialCore, removeGraphThemeControl } from '../../utils/spytialCore';
import { applyProjectionTransform } from '../../utils/projectionTransform';
import { useSterlingDispatch, useSterlingSelector } from '../../state/hooks';
import { selectColorMode } from '../../state/selectors';
import { colorModeSet } from '../../state/ui/uiSlice';
import { isColorMode } from '../../theme/colorMode';

/**
 * The signature label that Forge uses to indicate no more instances are available.
 * When all instances have been exhausted, Forge sends a special instance with this
 * signature containing an atom labeled "No more instances".
 */
const NO_MORE_INSTANCES_SIG_LABEL = 
  'No more instances! Some equivalent instances may have been removed through symmetry breaking.';

/**
 * Check if an AlloyDataInstance represents the "no more instances" state.
 * Forge signals this by sending an instance with a special signature.
 * 
 * @param alloyDataInstance The AlloyDataInstance to check (from CndCore)
 * @returns true if this instance indicates no more instances are available
 */
function isOutOfInstances(alloyDataInstance: any): boolean {
  try {
    const types = alloyDataInstance.getTypes?.() || [];
    return types.some((type: any) => {
      const typeId = type.id || type.getId?.() || '';
      return typeId === NO_MORE_INSTANCES_SIG_LABEL;
    });
  } catch {
    return false;
  }
}

// LayoutState bundles positions and transform together for temporal continuity
// These types match the spytial-core webcola-cnd-graph component API
export interface TransformInfo {
  k: number;  // scale
  x: number;  // translate x
  y: number;  // translate y
}

export type NodePositionHint = { id: string; x: number; y: number };

export interface LayoutState {
  positions: NodePositionHint[];
  transform: TransformInfo;
}

// Extend HTMLElementTagNameMap for the webcola-cnd-graph custom element
declare global {
  interface HTMLElementTagNameMap {
    'webcola-cnd-graph': HTMLElement & {
      renderLayout: (layout: any, options?: {
        policy?: { readonly name: string; apply: (context: any) => any };
        prevInstance?: any;
        currInstance?: any;
        priorPositions?: LayoutState;
      }) => Promise<void>;
      getLayoutState?: () => LayoutState;
      addToolbarControl?: (element: HTMLElement) => void;
      clear?: () => void;
      // Clears the manual-zoom flag and fits/centers content to the viewport
      // (same as the built-in recenter button). spytial-core >= 2.8.0.
      resetViewToFitContent?: () => void;
      // Theme API (spytial-core >= 2.8.0). setTheme re-tints a live graph with
      // no re-render; the element also fires a 'theme-changed' event when the
      // user picks a theme in its built-in Mode dropdown.
      setTheme?: (name: string, overrides?: Record<string, string>, nodeColors?: Record<string, number>) => void;
      // Node highlighting (spytial-core element API) — e.g. for previewing
      // which atoms/pairs a suggested layout selector targets.
      clearNodeHighlights?: () => void;
      highlightNodes?: (nodeIds: string[], color?: string) => boolean;
      highlightNodePairs?: (pairs: [string, string][], options?: { showBadges?: boolean }) => boolean;
    };
  }
}

interface SpyTialGraphProps {
  datum: DatumParsed<any>;
  cndSpec: string;
  /** Index of the current time step in a temporal trace */
  timeIndex?: number;
  /** Callback to share layout state with parent for cross-frame continuity */
  onLayoutStateChange?: (state: LayoutState) => void;
  /** Prior layout state from previous frame for temporal continuity */
  priorState?: LayoutState;
  onCndSpecChange?: (spec: string) => void;
  /** CND-derived projection configuration */
  projectionConfig?: CndProjection[];
  /** CND-derived sequence policy name */
  sequencePolicyName?: SequencePolicyName;
  /** User's current projection atom selections (type → atom ID) */
  projectionSelections?: Record<string, string>;
}

const SpyTialGraph = (props: SpyTialGraphProps) => {
  const {
    datum,
    cndSpec,
    timeIndex,
    priorState,
    onLayoutStateChange,
    projectionConfig = [],
    sequencePolicyName = 'ignore_history',
    projectionSelections = {}
  } = props;
  // App color mode, synced bidirectionally with the graph's own theme.
  const dispatch = useSterlingDispatch();
  const colorMode = useSterlingSelector(selectColorMode);
  const colorModeRef = useRef(colorMode);
  colorModeRef.current = colorMode;

  // Separate ref for the graph container - this div is NOT managed by React's children
  const graphContainerRef = useRef<HTMLDivElement>(null);
  const graphElementRef = useRef<HTMLElementTagNameMap['webcola-cnd-graph'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const draw = useEvidenceRenderer(datum, graphElementRef, setError);
  const [isLoading, setIsLoading] = useState(true);
  const [isCndCoreReady, setIsCndCoreReady] = useState(hasSpytialCore());
  const isInitializedRef = useRef(false);
  
  // Track the previous data instance for sequence policy continuity
  const prevInstanceRef = useRef<any>(null);

  // Use refs for projection/sequence props so they don't trigger re-layout.
  // These are derived from cndSpec (which IS a dependency), so when cndSpec
  // changes they'll already be updated by the time loadGraph runs.  But they
  // can also get new JS references without semantically changing (e.g. from
  // Redux selector returning new `[]` arrays), and we must NOT re-layout for
  // that.
  const projectionConfigRef = useRef(projectionConfig);
  projectionConfigRef.current = projectionConfig;
  const sequencePolicyNameRef = useRef(sequencePolicyName);
  sequencePolicyNameRef.current = sequencePolicyName;
  const projectionSelectionsRef = useRef(projectionSelections);
  projectionSelectionsRef.current = projectionSelections;
  // This is a seed for the next content change. A fresh viewport snapshot
  // from the parent must not trigger another layout or recenter the graph.
  const priorStateRef = useRef(priorState);
  priorStateRef.current = priorState;

  // Use a ref to store the latest onLayoutStateChange callback
  // This avoids stale closure issues in event listeners
  const onLayoutStateChangeRef = useRef(onLayoutStateChange);
  onLayoutStateChangeRef.current = onLayoutStateChange;

  // Poll for CndCore availability if not ready yet
  useEffect(() => {
    if (isCndCoreReady) return;

    const checkCndCore = () => {
      if (hasSpytialCore()) {
        console.log('CndCore is now available');
        setIsCndCoreReady(true);
        return true;
      }
      return false;
    };

    // Check immediately
    if (checkCndCore()) return;

    // Poll every 100ms for up to 10 seconds
    let attempts = 0;
    const maxAttempts = 100;
    const intervalId = setInterval(() => {
      attempts++;
      if (checkCndCore() || attempts >= maxAttempts) {
        clearInterval(intervalId);
        if (attempts >= maxAttempts && !isCndCoreReady) {
          console.error('CndCore did not load within timeout');
          setError('CnD Core library failed to load. Please refresh the page.');
          setIsLoading(false);
        }
      }
    }, 100);

    return () => clearInterval(intervalId);
  }, [isCndCoreReady]);

  /**
   * Load and render the graph using SpyTial/CnD
   */
  const loadGraph = useCallback(async (signal: AbortSignal) => {
    if (!graphElementRef.current) return;
    
    setIsLoading(true);
    setError(null);

    // Check if CndCore is available
    const core = getSpytialCore();
    if (!core) {
      setError('CnD Core library is not available. Please check your internet connection.');
      setIsLoading(false);
      return;
    }

    try {
      // Get the raw Alloy XML from the datum
      const alloyXml = datum.data;
      if (!alloyXml) {
        throw new Error('No Alloy XML data available in datum');
      }

      // Step 1: Parse Alloy XML using CndCore
      //console.log('Parsing Alloy XML...');
      const alloyDatum = core.AlloyInstance.parseAlloyXML(alloyXml);
      
      if (!alloyDatum.instances || alloyDatum.instances.length === 0) {
        throw new Error('No instances found in Alloy XML');
      }

      // Step 2: Create AlloyDataInstance for the current time index
      // For temporal traces, select the instance at the current time step
      const instanceIndex = timeIndex !== undefined ? Math.min(timeIndex, alloyDatum.instances.length - 1) : 0;
      const alloyDataInstance = new core.AlloyDataInstance(alloyDatum.instances[instanceIndex]);
      // console.log('Created Alloy Data Instance:', {
      //   instanceIndex,
      //   totalInstances: alloyDatum.instances.length,
      //   types: alloyDataInstance.getTypes().length,
      //   atoms: alloyDataInstance.getAtoms().length,
      //   relations: alloyDataInstance.getRelations().length
      // });

      // Check if this is the "no more instances" marker from Forge
      if (isOutOfInstances(alloyDataInstance)) {
        console.log('No more instances available from Forge');
        setError('No more instances available. All satisfying instances have been exhausted.');
        setIsLoading(false);
        // Clear the graph to show there's nothing to display
        if (graphElementRef.current?.clear) {
          graphElementRef.current.clear();
        }
        return;
      }

      // Step 3: Create SGraphQueryEvaluator for layout generation
      // IMPORTANT: Initialize with the ORIGINAL (un-projected) instance so that
      // orderBy selectors and layout selectors can see all atoms.
      const sgraphEvaluator = new core.SGraphQueryEvaluator();
      sgraphEvaluator.initialize({ sourceData: alloyDataInstance });

      // Step 4: Parse layout specification
      // Use parseCndFile to extract only the layout YAML (stripping projections/sequence blocks)
      const parsedCnd = parseCndFile(cndSpec || '');
      let layoutSpec = null;
      try {
        layoutSpec = core.parseLayoutSpec(parsedCnd.layoutYaml);
        if (window.clearAllErrors) {
          window.clearAllErrors();
        }
      } catch (parseError: any) {
        console.error('Layout spec parse error:', parseError);
        if (window.showParseError) {
          window.showParseError(parseError.message, 'Layout Specification');
        }
        layoutSpec = core.parseLayoutSpec('');
      }

      // Step 5: Apply projection transform (pre-layout data transformation)
      // This replaces the old pattern of passing projections to generateLayout()
      let instanceForLayout = alloyDataInstance;
      let projectionChoices: any[] = [];

      const currentProjectionConfig = projectionConfigRef.current;
      const currentProjectionSelections = projectionSelectionsRef.current;

      if (currentProjectionConfig.length > 0) {
        try {
          const selectionsCopy = { ...currentProjectionSelections };
          // applyProjectionTransform expects { sig, orderBy } — our CndProjection uses { type, orderBy }
          const projectionsForCore = currentProjectionConfig.map(p => ({ sig: p.type, orderBy: p.orderBy }));
          const projResult = applyProjectionTransform(
            core,
            alloyDataInstance,
            projectionsForCore,
            selectionsCopy,
            {
              evaluateOrderBy: (selector: string) => {
                try {
                  return sgraphEvaluator.evaluate(selector).selectedTwoples();
                } catch {
                  return [];
                }
              },
              onOrderByError: (selector: string, error: unknown) => {
                console.warn(`[SpyTialGraph] orderBy evaluation failed for "${selector}":`, error);
              }
            }
          );
          if (projResult && projResult.instance) {
            instanceForLayout = projResult.instance;
          }
          if (projResult && Array.isArray(projResult.choices)) {
            projectionChoices = projResult.choices;
          }
        } catch (err: any) {
          console.error('Projection transform failed:', err);
          // Fall back to un-projected instance
        }
      }

      // Update projection controls with projection choices
      if (window.updateProjectionData) {
        window.updateProjectionData(projectionChoices);
      }

      // Step 6: Create LayoutInstance and generate layout
      const ENABLE_ALIGNMENT_EDGES = true;
      const instanceNumber = 0;
      const layoutInstance = new core.LayoutInstance(
        layoutSpec,
        sgraphEvaluator,
        instanceNumber,
        ENABLE_ALIGNMENT_EDGES
      );

      const layoutResult = layoutInstance.generateLayout(instanceForLayout);

      // Check for selector errors
      if (layoutResult.selectorErrors && layoutResult.selectorErrors.length > 0) {
        console.warn('Selector errors:', layoutResult.selectorErrors);
        if (window.showSelectorErrors) {
          window.showSelectorErrors(layoutResult.selectorErrors);
        }
        if (graphElementRef.current) {
          // Clear stale graph (alignment edges etc.) before showing error state
          if (graphElementRef.current.clear) {
            graphElementRef.current.clear();
          }
          graphElementRef.current.setAttribute('unsat', '');
        }
        setIsLoading(false);
        return;
      }

      // Check for layout errors
      if (layoutResult.error) {
        console.error('Layout generation error:', layoutResult.error);
        
        if (layoutResult.error.type === 'hidden-node-conflict' && window.showHiddenNodeConflict) {
          window.showHiddenNodeConflict(layoutResult.error.errorMessages);
        } else if (layoutResult.error.errorMessages) {
          if (window.showPositionalError) {
            window.showPositionalError(layoutResult.error.errorMessages);
          } else {
            setError(`Positional constraint conflict: ${layoutResult.error.message}`);
          }
        } else if (layoutResult.error.overlappingNodes) {
          if (window.showGroupOverlapError) {
            window.showGroupOverlapError(layoutResult.error.message);
          } else {
            setError(`Group overlap error: ${layoutResult.error.message}`);
          }
        } else {
          if (window.showGeneralError) {
            window.showGeneralError(`Layout generation error: ${layoutResult.error.message}`);
          } else {
            setError(`Layout generation error: ${layoutResult.error.message}`);
          }
        }

        if (graphElementRef.current) {
          graphElementRef.current.setAttribute('unsat', '');
        }
      }

      // Step 7: Render the layout with sequence policy for temporal continuity
      if (graphElementRef.current && layoutResult.layout) {
        // Clear unsat state on success
        graphElementRef.current.removeAttribute('unsat');

        // Build render options with sequence policy support
        const renderOptions: any = {};
        const priorState = priorStateRef.current;
        const hasPriorState = priorState && priorState.positions && priorState.positions.length > 0;
        const currentSequencePolicy = sequencePolicyNameRef.current;

        if (hasPriorState && currentSequencePolicy && currentSequencePolicy !== 'ignore_history') {
          // Use sequence policy API for inter-step continuity
          try {
            if (typeof core.getSequencePolicy === 'function') {
              const policy = core.getSequencePolicy(currentSequencePolicy);
              if (policy) {
                renderOptions.policy = policy;
                renderOptions.currInstance = alloyDataInstance;
                renderOptions.priorPositions = priorState;
                // prevInstance may be null on the first transition — that's OK,
                // the web component will still morph using priorPositions.
                if (prevInstanceRef.current) {
                  renderOptions.prevInstance = prevInstanceRef.current;
                }
              } else {
                // Policy lookup returned null/undefined — fall back to simple prior state
                renderOptions.priorPositions = priorState;
              }
            } else {
              // getSequencePolicy not available — fall back to simple prior state
              renderOptions.priorPositions = priorState;
            }
          } catch (err) {
            console.warn('[SpyTialGraph] Failed to get sequence policy:', err);
            // Fall back to simple prior state on error
            renderOptions.priorPositions = priorState;
          }
        } else if (hasPriorState) {
          // Fallback: simple prior state passing (ignore_history / no policy)
          renderOptions.priorPositions = priorState;
        }

        await draw(
          layoutResult.layout,
          Object.keys(renderOptions).length > 0 ? renderOptions : undefined
        );

        // Navigating to another result can dispose or reuse this graph while
        // layout is pending. Never apply the old witness to a new diagram.
        if (signal.aborted || !graphElementRef.current) return;

        // Re-fit the viewport to the freshly rendered content. With morph
        // transitions the graph restores the prior viewport and suppresses its
        // own auto-fit once the user has zoomed/panned, which leaves a new
        // instance / layout / time step framed by the stale viewport (users
        // then had to click recenter). Every loadGraph() here is a content
        // change — zoom/pan/drag are internal and never re-render — so fitting
        // unconditionally is correct; in-instance manual zoom is untouched.
        graphElementRef.current.resetViewToFitContent?.();

        // Track the current instance for next step's sequence policy
        prevInstanceRef.current = alloyDataInstance;
      }

      setIsLoading(false);
    } catch (err: any) {
      if (signal.aborted) return;
      console.error('Error rendering SpyTial graph:', err);
      setError(`Error rendering graph: ${err.message}`);
      setIsLoading(false);
    }
  }, [draw, datum.data, datum.id, cndSpec, timeIndex]);

  // Create and mount the webcola-cnd-graph element once.
  // useLayoutEffect (not useEffect) so the cleanup runs synchronously during the
  // commit phase — ahead of React removing the host DOM — letting us detach the
  // element ourselves and swallow any teardown error from the graph's
  // disconnectedCallback (spytial-core can throw on an empty edge path).
  useLayoutEffect(() => {
    if (!graphContainerRef.current || isInitializedRef.current) return;

    // Create the webcola-cnd-graph custom element
    const graphElement = document.createElement('webcola-cnd-graph') as HTMLElementTagNameMap['webcola-cnd-graph'];
    graphElement.id = 'spytial-graph-container';
    graphElement.setAttribute('layoutFormat', 'default');
    graphElement.setAttribute('transition-mode', 'morph');
    graphElement.setAttribute('aria-label', 'Interactive graph visualization');
    // Start the graph on the app's current theme (declarative; applied by the
    // element's attributeChangedCallback).
    graphElement.setAttribute('theme', colorModeRef.current);
    // CopeAndDrag owns theming globally, so drop the graph's built-in per-graph
    // Mode (theme) dropdown from its toolbar.
    removeGraphThemeControl(graphElement);
    graphElement.style.cssText = `
      width: 100%;
      height: 100%;
      min-height: 0;
      display: block;
    `;

    // Listen for layout-complete event to capture FINAL layout state after WebCola constraints
    // This is crucial for temporal consistency - we want positions AFTER constraints are applied
    const handleLayoutComplete = (e: CustomEvent) => {
      //console.log('Layout complete! Capturing final layout state for temporal consistency.');
      
      // Use getLayoutState() to get complete state (positions + transform)
      if (graphElementRef.current?.getLayoutState && onLayoutStateChangeRef.current) {
        const layoutState = graphElementRef.current.getLayoutState();
        if (layoutState && layoutState.positions && layoutState.positions.length > 0) {
          // console.log(`Captured layout state: ${layoutState.positions.length} positions, transform: k=${layoutState.transform.k.toFixed(2)}`);
          onLayoutStateChangeRef.current(layoutState);
        }
      }
    };

    // Listen for node drag end to update layout state
    const handleNodeDragEnd = (e: CustomEvent) => {
      //console.log('Node drag ended, updating layout state');
      if (graphElementRef.current?.getLayoutState && onLayoutStateChangeRef.current) {
        const layoutState = graphElementRef.current.getLayoutState();
        if (layoutState && layoutState.positions && layoutState.positions.length > 0) {
          onLayoutStateChangeRef.current(layoutState);
        }
      }
    };

    // Listen for viewBox changes (zoom/pan) to update layout state
    const handleViewBoxChange = (e: CustomEvent) => {
      // When zoom/pan changes, update the full layout state (which includes transform)
      if (graphElementRef.current?.getLayoutState && onLayoutStateChangeRef.current) {
        const layoutState = graphElementRef.current.getLayoutState();
        if (layoutState && layoutState.positions && layoutState.positions.length > 0) {
          onLayoutStateChangeRef.current(layoutState);
        }
      }
    };

    // Graph -> app sync: when the user picks a theme in the graph's built-in
    // Mode dropdown, follow it for the app chrome. (setTheme() does NOT fire
    // this event, so app -> graph pushes never loop back.)
    const handleThemeChanged = (e: CustomEvent) => {
      const name = e?.detail?.theme;
      if (isColorMode(name)) dispatch(colorModeSet(name));
    };

    graphElement.addEventListener('layout-complete', handleLayoutComplete as EventListener);
    graphElement.addEventListener('node-drag-end', handleNodeDragEnd as EventListener);
    graphElement.addEventListener('viewbox-change', handleViewBoxChange as EventListener);
    graphElement.addEventListener('theme-changed', handleThemeChanged as EventListener);

    graphContainerRef.current.appendChild(graphElement);
    graphElementRef.current = graphElement;
    isInitializedRef.current = true;

    // Cleanup on unmount
    return () => {
      if (graphElementRef.current) {
        graphElementRef.current.removeEventListener('layout-complete', handleLayoutComplete as EventListener);
        graphElementRef.current.removeEventListener('node-drag-end', handleNodeDragEnd as EventListener);
        graphElementRef.current.removeEventListener('viewbox-change', handleViewBoxChange as EventListener);
        graphElementRef.current.removeEventListener('theme-changed', handleThemeChanged as EventListener);

        // Detach the element ourselves before React removes the container.
        // spytial-core >=2.8.1 makes disconnectedCallback teardown safe, so
        // clear()/remove() no longer throw during dispose.
        graphElementRef.current.clear?.();
        graphElementRef.current.remove();
      }
      graphElementRef.current = null;
      isInitializedRef.current = false;
    };
  }, []); // Only run once on mount

  // Load graph when datum, cndSpec, timeIndex changes, BUT only after CndCore is ready
  useEffect(() => {
    if (graphElementRef.current && isCndCoreReady) {
      const request = new AbortController();
      loadGraph(request.signal);
      return () => request.abort();
    }
  }, [datum.data, cndSpec, timeIndex, loadGraph, isCndCoreReady]);

  // App -> graph sync: re-tint the live graph whenever the app color mode
  // changes (setTheme re-tints in place, no re-render needed).
  useEffect(() => {
    graphElementRef.current?.setTheme?.(colorMode);
  }, [colorMode]);

  return (
    <div
      className="absolute inset-0 flex flex-col"
      style={{
        background: 'var(--ccd-surface)',
        overflow: 'hidden'
      }}
    >
      {/* This div is where we manually mount the custom element - React won't touch its children */}
      <div 
        ref={graphContainerRef} 
        style={{
          flex: 1,
          position: 'relative',
          minHeight: 0,
          cursor: 'default'
        }}
      />
      {/* React-managed overlay elements */}
      {isLoading && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ zIndex: 10, pointerEvents: 'none', background: 'var(--ccd-surface)', opacity: 0.75 }}
        >
          <div style={{ color: 'var(--ccd-ink-muted)' }}>Loading graph...</div>
        </div>
      )}
      {error && (
        <div 
          className="absolute bottom-0 left-0 right-0 p-4 bg-red-100 border-t border-red-300 text-red-700"
          style={{ zIndex: 20 }}
        >
          <strong>Error:</strong> {error}
        </div>
      )}
    </div>
  );
};

export { SpyTialGraph };
