# Developer Guide

How to run, build, and work on Cope and Drag locally.

## Prerequisites

- Node 20.19+ (CI runs Node 22)
- Yarn 1.x

## Running the app

```bash
yarn install
yarn run dev:forge   # dev mode for Forge
# or
yarn run dev:alloy   # dev mode for Alloy (also needed for the mock provider)
```

The app runs on `http://localhost:8081`. When running against a Forge provider, the instance-provider port is appended as a query parameter — e.g. `http://localhost:8081/?62703` if the provider port is `62703`. In Forge, you can set `sterling_port` in the run options to pin the provider port so the URL stays stable across runs.

### Loading a mock trace directly

Use `Manual Datum` near the bottom of the screen and paste in Alloy-style instance XML.

## Building

```bash
yarn run build:forge   # for Forge
yarn run build:alloy   # for Alloy
```

Both produce output in `dist/` (with subfolders). To update Forge, copy the contents of `dist/` into Forge's `sterling/build` folder after deleting everything that was already there.

## Working on the docs

Docs are a [VitePress](https://vitepress.dev/) site under [`docs/`](./docs).

```bash
yarn docs:dev       # local dev server on :5173
yarn docs:build     # static build to docs/.vitepress/dist
yarn docs:preview   # preview the production build
```

On push to `main`, `.github/workflows/deploy-pages.yml` builds and deploys the docs site to GitHub Pages.

### Docs gotchas

- The docs site has its own `docs/package.json` — VitePress is not a root devDependency.
- `docs/postcss.config.cjs` is intentionally empty; it overrides the root Tailwind PostCSS config so VitePress doesn't try to run Tailwind on its theme CSS.

## Code layout

### Layout and theme

- `RelationStylePanel.tsx`
- `alloy-graph/srcnew` + `generateGraph.ts` — graph layout; the theme is applied here.

### SpyTial / CnD integration

The Graph view uses SpyTial (Cope and Drag) for visualization instead of DAGRE.

- `GraphView/SpyTialGraph.tsx` — React component wrapping the SpyTial `webcola-cnd-graph` custom element.
- `AppDrawer/graph/theme/GraphLayoutDrawer.tsx` — the layout drawer where you can edit and apply CnD specifications.
- CnD specifications are stored in Redux state and trigger re-renders of the SpyTial graph.

## Provider-driven feature flags

The app hides/shows UI features based on capabilities advertised by the provider. The provider may include an optional `features: string[]` field in the meta payload it sends at startup:

```json
{
  "type": "meta",
  "version": 1,
  "payload": {
    "name": "my-provider",
    "views": ["graph", "table", "script"],
    "generators": ["run", "check"],
    "features": []
  }
}
```

A host that supplies its own command result can advertise `"embedded"` in
`features` and set `name` to its application name. The window title, navigation
and help use that name. Explorer retains history and omits command selection.
The host must answer the initial `data` request.

Providers advertising `"stateful-evaluation"` or `evaluator: "alloy"` receive
the selected zero-based trace index in `eval.payload.state`. The evaluator
records the state with each expression. Legacy evaluators retain the first-state
notice. Native trace buttons receive `click.payload.context.state` in Graph,
Table and Script. A host can expose `{"text":"Fork here","onClick":"fork"}`
and translate state `i` to Alloy's prefix length `i + 1`. Ordinary instances
and viewer-only projections have no solver state index.

For counterfactuals, include `nearMissOptions` on the original UNSAT result.
Each search returns a fresh datum with `nearMiss.originalId`, `keep` and either
`violations` with `previous` and `more`, or `reason: "fixed-unsat"`. Return the
source clause verbatim in `formula.text` when available. The viewer displays
it without reconstructing a declaration. A provider can signal exhaustion
by updating the current witness with `nearMiss.more: "exhausted"`.

The viewer keeps the source order of `nearMissOptions.rules`. Both `keep`
and the sets in `previous` use zero-based indices into that array. Include
the current relaxed set in `previous` and report `violations` in the same
order as its indices. The viewer accepts either appended or prepended
sets. Supply the bindings and evaluated expressions in `violations[].cases`.

**This instance** describes the displayed witness. **Require** edits
`keep` for a new search. On a failed refinement, the viewer retains the
witness and the submitted selection. The diagram keeps its normal styling.

## Release flow

Version bumps go in `package.json`. See `RELEASE.md` for the full release checklist.
