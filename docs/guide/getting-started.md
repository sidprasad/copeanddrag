# Getting Started

> This guide is under construction.

Cope and Drag (CnD) is a diagramming approach built on top of [Sterling](https://sterling-js.github.io/), the model visualizer for [Alloy](https://alloytools.org/) and [Forge](https://forge-fm.org/). Instead of relying on a force-directed or hierarchical layout engine, CnD lets you describe *spatial relationships* — "this is above that", "these group together", "this flows left-to-right" — and solves for a layout that satisfies them.

## What you'll find here

- **[CnD Language](/cnd/)** — the selector and constraint DSL.
- **Guide** (this section) — install, embed, and use CnD with Alloy or Forge.

## Feature tour

- **[CnD language](/cnd/)** — constraints and directives for spatial layout.
- **[Projections](/cnd/projections)** — slice an instance along a sig axis, render multiple panes.
- **[Temporal mode](/cnd/temporal)** — navigate traces from `forge/temporal` models with a sequence policy.
- **[Edit mode](/guide/edit-mode)** *(experimental)* — modify an instance in-browser and export as `inst`.

Poke at the [demos](https://github.com/sidprasad/copeanddrag/tree/main/demos) to see each feature in use — notably [`demos/gc`](https://github.com/sidprasad/copeanddrag/tree/main/demos/gc) (projections), [`demos/rc2/goats_and_wolves.cnd`](https://github.com/sidprasad/copeanddrag/blob/main/demos/rc2/goats_and_wolves.cnd) (temporal), and [`demos/bst`](https://github.com/sidprasad/copeanddrag/tree/main/demos/bst) (pure layout).

## Install and run from source

```bash
git clone https://github.com/sidprasad/copeanddrag.git
cd copeanddrag
yarn install
yarn run dev:forge   # or: yarn run dev:alloy
```

The app serves on `http://localhost:8081`. If you're pointing at a Forge provider on a non-default port, append it as a query parameter — e.g. `http://localhost:8081/?62703`.

To explore CnD without running a solver, use `yarn run dev:mock` — it serves bundled Alloy/Forge XML fixtures over an in-process fake WebSocket, with no provider process required. Good for UI work, docs screenshots, demos, and deterministic test scenarios.

Each fixture is exposed as a Sterling "generator" — pick one in the Explorer tab and click **Run** to load it, the same flow as a real Forge/Alloy run. To skip the picker on load, pass a `?fixture=<name>` query param (e.g. `http://localhost:8081/?fixture=rc`) and the mock auto-serves that fixture. The registry lives at [packages/sterling-connection/src/mock/fixtures.ts](https://github.com/sidprasad/copeanddrag/blob/main/packages/sterling-connection/src/mock/fixtures.ts) — add a new `.xml` fixture by dropping it in the tree and registering one line.

## Next steps

- Read the [CnD language overview](/cnd/).
- Skim the [YAML specification](/cnd/yaml-spec) for the full constraint and directive reference.

## Explain a Forge UNSAT result

Run a static relational command in **Explorer**. When Forge reports UNSAT
and supplies rules it can relax, the first counterfactual opens automatically.
The original command remains UNSAT. The diagram shows an instance that becomes
possible when the indicated clauses are relaxed within the same bounds.

To try the storage example, start `yarn dev:forge` in this checkout. In another
terminal, run `racket demos/near-miss/storage.frg -O run_sterling serve -O sterling_port 17100`.
Open the [local viewer](http://localhost:8081/?17100) and run **placement**.

- The first diagram puts two replicas on one disk. Compare the highlighted
  edges with the `lone d.copies` clause in `separated`.
- **Next** finds a different minimal set of relaxed clauses. In the second
  diagram, the disks stay separate and replicas are missing from storage.
  **Previous** returns to the first diagram. The last diagram stays visible
  when there are no more rule sets.
- Open **Rules** and check each clause that must hold. Unchecked clauses
  may still hold. With both rules checked, no counterfactual exists.
  Uncheck one and try again. The optional UNSAT core is also under **Rules**.

Each clause appears with its source location when available. Forge sends
expanded formulas. For a rule like `all d: Disk | lone d.copies`, the table
lists each disk that violates the rule under `d` and its replicas under
`d.copies`. The rule allows at most one replica per disk. An empty result
appears as `none`.

The graph initially highlights all reported evidence. Choose **Highlight**
beside a clause or select an underlined atom to isolate its part of the
diagram. Select it again or choose **Show all evidence** to restore the
overview. Each counterfactual remembers its selection.

Expand long lists to see the remaining bindings or tuples. Collapsing the
text leaves the highlights unchanged. Only direct binary field reads can
identify specific edges.
