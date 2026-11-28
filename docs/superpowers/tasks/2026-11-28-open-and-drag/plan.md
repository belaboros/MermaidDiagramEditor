# Open a Mermaid Flowchart and Drag Its Shapes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser app that opens a `.mmd`/`.mermaid` flowchart, renders it with Mermaid's layout, refuses unsupported files, and lets the user drag shapes with attached edges following on a pan/zoom canvas.

**Architecture:** Make Mermaid's SVG interactive (spec Approach A). All Mermaid knowledge lives in `src/mermaidAdapter.ts`, which has two outputs from the same header-stripped text: `parseModel` (parsed model) and `renderView` (SVG plus element lookups). `validate`, `geometry`, `viewport` and `positions` are pure modules with no DOM and no Mermaid. `view.ts` owns `placeNode`, the only code that moves a node. `app.ts` runs the open pipeline and swaps the screen in one commit step.

**Tech Stack:** TypeScript, Vite, Vitest (jsdom only where a test needs it), Playwright (Chromium), `mermaid` pinned to an exact version (no `^`). No UI framework.

**Spec:** `docs/superpowers/tasks/2026-11-28-open-and-drag/spec.md`

Commit per task using the repository's existing convention. The repo is greenfield, on branch `feature/open-and-drag`.

## Global Constraints

- `mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })`, exact version pinned in `package.json`.
- Accepted extensions are `.mmd` and `.mermaid`. One flowchart per file.
- Zoom is clamped to 10%–400%. If the fit scale is below 10%, the fit scale is the minimum (see note on AR-9 in T7).
- The app is served by the Vite dev/preview server on `localhost`, the secure context `showOpenFilePicker` needs. Playwright's `webServer` uses `vite preview`.
- Messages, the file name and any text from the file go into the page via `textContent`, never `innerHTML` (AR-3).
- Validation runs on the parsed model only, never on regexes over the text. The one regex in the code base strips headers (T2).
- Nothing writes to the file in this slice.

## Review Focus

1. Opening a file that passes validation but fails to render must leave the current diagram and positions intact (AR-2). Pinned in T8.
2. Two opens racing: only the most recently chosen file may reach the screen. Pinned in T8.
3. A refusal message containing `<img onerror>` markup from the file is shown literally. Pinned in T8.
4. A drag interrupted by `pointercancel`/`lostpointercapture` leaves `positions` equal to the drawn position (AC8). Pinned in T6.
5. Declining readwrite permission still opens the file (AR-6). Pinned in T8.

---

### T1: Scaffold and Mermaid spike

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts` (Vitest config included), `playwright.config.ts`, `index.html`, `src/main.ts`, `e2e/spike.spec.ts`, `src/mermaidSelectors.ts`, `tests/fixtures/basic.mmd`

**Interfaces:** Produces `src/mermaidSelectors.ts`, the verified constants for the pinned version: the node group selector and how a node id maps to a source id, the edge path selector and how it maps to a model edge index, the edge label selector, and the parser/db accessors for direction, vertices (with shape), edges (with start/end, stroke/type), subgraphs, classes, styles, linkStyle and click data. It also records `suppressErrorRendering` support, the render-id removal behaviour and whether `@{ shape: rect }` exists. These facts go in a header comment.

- [ ] **Step 1:** Scaffold with `npm create vite` (vanilla-ts), then add `vitest`, `jsdom`, `@playwright/test` and `mermaid@<exact>`. Scripts: `dev`, `build`, `preview`, `test`, `e2e`.
- [ ] **Step 2:** Write `e2e/spike.spec.ts`. It renders `basic.mmd` (`flowchart LR` with 4 rectangle nodes and 6 edges: a labelled edge, a dotted edge, a thick edge, two parallel edges A→B and a self-loop) in the page, then asserts: one node element per source id, one path per model edge, one label element per labelled edge, and that `getBBox()` of each node is non-zero.
- [ ] **Step 3:** Run `npx playwright test e2e/spike.spec.ts` and confirm it fails until the selectors are filled in. Fill `mermaidSelectors.ts` from what the rendered DOM and the db actually show, then rerun until it passes.

Test-first: yes — `spike.spec.ts` fails when it cannot map every model node and edge of `basic.mmd` to exactly one SVG element.

### T2: Header stripping and extension check

**Files:** Create `src/headers.ts`, `tests/headers.test.ts`

**Interfaces:** Produces `stripHeaders(text: string): string`, which removes a leading `---…---` front-matter and every `%%{…}%%` directive and keeps `%%` comments. Also `hasAcceptedExtension(name: string): boolean`, which is case-insensitive for `.mmd` and `.mermaid`.

- [ ] Tests cover: front-matter removed, init directive removed (single- and multi-line), `%% comment` kept, the original string left unmodified, and `x.md`/`x.txt` rejected while `X.MMD` is accepted. Then implement.

Test-first: yes — `stripHeaders('---\ntitle: t\n---\nflowchart LR\nA')` returns `'flowchart LR\nA'`.

### T3: Adapter: parsed model

**Files:** Create `src/mermaidAdapter.ts` (the model part), `src/model.ts`, `tests/mermaidAdapter.test.ts` (`// @vitest-environment jsdom`), `tests/fixtures/*.mmd`

**Interfaces:** Consumes `mermaidSelectors.ts`. Produces:

```ts
type Direction = 'TB' | 'BT' | 'LR' | 'RL';
interface ModelNode { id: string; label: string; shape: string }   // id = source id
interface ModelEdge { index: number; from: string; to: string; label?: string; hasStyleProps: boolean }
interface DiagramModel { type: string; direction: Direction; nodes: ModelNode[]; edges: ModelEdge[];
  flags: { subgraphs: boolean; styling: boolean; linkStyle: boolean; clicks: boolean } }
type ParseResult = { ok: true; model: DiagramModel } | { ok: false; error: string };
function parseModel(stripped: string): Promise<ParseResult>;
```

- [ ] Fixtures (one per refusal, plus valid ones): `subgraph.mmd`, `style.mmd`, `classdef.mmd`, `class-shorthand.mmd` (`:::`), `linkstyle.mmd`, `edge-anim.mmd`, `click.mmd`, `rounded.mmd`, `rhombus.mmd`, `sequence.mmd`, `invalid.mmd`, `markup.mmd` (an invalid file whose text contains `<img src=x onerror=alert(1)>`), `init-directive.mmd`, `frontmatter.mmd`. Tests assert the model fields for `basic.mmd` and the flag or shape for each fixture. Then implement over Mermaid's parser/db as T1 found it. If the db cannot run under jsdom, move these assertions into a Playwright spec and record that in the selectors header.

Test-first: yes — `parseModel` on `basic.mmd` returns direction `LR`, 4 nodes and 6 edges with the right `from`/`to`.

### T4: Validation

**Files:** Create `src/validate.ts`, `tests/validate.test.ts`

**Interfaces:** Consumes `DiagramModel`. Produces `type Refusal = { reason: RefusalReason; message: string }` and `validate(model: DiagramModel): Refusal | null`. `RefusalReason` is one of `'extension' | 'parse' | 'not-flowchart' | 'subgraph' | 'styling' | 'linkstyle' | 'click' | 'shape' | 'render'`. A plain rectangle is a bare id, `id[text]` or `@{ shape: rect }`. Every other shape is refused, including rounded. Edge style/animation properties (`hasStyleProps`) are refused as `linkstyle`. Also `extensionRefusal(name: string): Refusal | null` and `parseRefusal(error: string): Refusal`.

- [ ] The tests build one hand-built `DiagramModel` per reason and assert the reason, a message that names it, and `null` for a valid model. Then implement.

Test-first: yes — `validate({...valid, flags: {...f, subgraphs: true}})?.reason === 'subgraph'`.

### T5: Geometry

**Files:** Create `src/geometry.ts`, `tests/geometry.test.ts`

**Interfaces:** Produces:

```ts
type Shape = { kind: 'rect'; cx: number; cy: number; w: number; h: number };
function borderPoint(shape: Shape, towards: Point): Point;
function edgeCurve(src: Shape, dst: Shape, dir: Direction, fanOffset: number): { d: string; mid: Point };
function fanOffsets(count: number, spacing?: number): number[];   // symmetric around 0
function translatePath(d: string, dx: number, dy: number): string; // self-loops move rigidly
```

`borderPoint` switches on `kind`, so adding a shape later is an added case. `edgeCurve` draws a cubic Bézier between the two border points. Its control points are offset along the flow axis of `dir` (half the distance between the ends), and both are shifted perpendicular by `fanOffset`. `mid` is the curve at t = 0.5.

- [ ] Tests: border point on each side and at a corner diagonal, `LR` tangents horizontal, `TB` tangents vertical, `fanOffsets(2)` gives `[-s/2, s/2]`, `translatePath` shifts every coordinate, and `mid` lies at t = 0.5. Then implement.

Test-first: yes — `borderPoint({kind:'rect',cx:0,cy:0,w:20,h:10},{x:100,y:0})` equals `{x:10,y:0}`.

### T6: Positions, render view and placeNode

**Files:** Create `src/positions.ts`, `src/view.ts`, extend `src/mermaidAdapter.ts` with `renderView`, add `tests/positions.test.ts` and `e2e/view.spec.ts`

**Interfaces:**

```ts
// positions.ts, matching the spec's types
type Point = { x: number; y: number }; type Positions = Record<string, Point>;
interface OpenedDiagram { name: string; text: string; handle?: FileSystemFileHandle; positions: Positions }
function seedPositions(ids: string[], centreOf: (id: string) => Point): Positions;
// mermaidAdapter.ts
function renderView(stripped: string, model: DiagramModel): Promise<RenderedView>; // throws on failure
interface RenderedView { svg: SVGSVGElement; root: SVGGElement; nodeEl(id: string): SVGGElement;
  edgeEl(index: number): SVGPathElement; labelEl(index: number): SVGGElement | null }
// view.ts
class DiagramView { constructor(view: RenderedView, model: DiagramModel, opened: OpenedDiagram);
  placeNode(id: string, p: Point): void; attachDrag(toDiagram: (e: PointerEvent) => Point): void }
```

`renderView` renders off-screen with a fresh id (`'mde-' + counter`) and `suppressErrorRendering: true`. It throws if any model node or edge has no element. Keys are source ids. Centres are in the root group's user space via `getCTM` relative to `root`, not parsed from `transform`. At construction, `DiagramView` builds a node→edge-index map, caches node `Shape`s and parallel-edge fan offsets, and seeds `positions`. `placeNode` sets the node's transform, writes `positions[id]`, and rewrites the `d` of each attached edge's own path element (it never replaces the element), then moves its label to `mid`. Self-loops use `translatePath`. An edge that has been redrawn once stays in the redrawn style. Drag uses pointer capture and calls `placeNode` on every move. The drag ends on `pointerup`, `pointercancel` or `lostpointercapture`.

- [ ] Unit test for `positions.ts`: `seedPositions` keys every id and round-trips through `JSON.stringify`.
- [ ] `e2e/view.spec.ts`: after `placeNode('A', p)`, `positions.A` equals `p`, the attached edge's path is the same element with a changed `d` and the same `marker-end`/class, an unattached edge's `d` is unchanged, and after `pointercancel` mid-drag `positions` equals the drawn centre. Then implement.

Test-first: yes — `view.spec.ts` fails because `placeNode('A', …)` does not change the `d` of A's edge path.

### T7: Viewport

**Files:** Create `src/viewport.ts`, `tests/viewport.test.ts`

**Interfaces:** Produces `type View = { scale: number; tx: number; ty: number }`, plus `fit(bounds, win): View`, `zoomAt(v: View, factor: number, pointer: Point, minScale: number): View`, `pan(v, dx, dy): View` and `toDiagram(v, screen: Point): Point`. The clamp is `[min(0.1, fitScale), 4]`.

- [ ] Tests: `zoomAt` keeps the diagram point under the pointer fixed, the clamp works at 4 and at 0.1, a fit scale of 0.05 is allowed, and `fit` centres the bounds. Then implement.

Test-first: yes — after `zoomAt(v, 2, p, 0.1)`, `toDiagram(v', p)` equals `toDiagram(v, p)`.

Note: the arch review's AR-9 found that a 10% floor makes AC1's "fitted to the window" impossible for very large diagrams. Lowering the floor to the fit scale satisfies AC1 and AC3 without adding scope.

### T8: App shell, open pipeline and smoke test

**Files:** Create `src/app.ts`, `src/fileOpen.ts`, `e2e/smoke.spec.ts`; modify `index.html` and `src/main.ts`

**Interfaces:** Consumes everything above. `openFile(): Promise<{ name: string; text: string; handle?: FileSystemFileHandle } | null>` uses `showOpenFilePicker({ types: [{ accept: { 'text/plain': ['.mmd', '.mermaid'] } }] })` and then `handle.requestPermission({ mode: 'readwrite' })`. If permission is declined or the request throws, the handle is still kept and the file still opens. Without the API, `openFile` falls back to a hidden `<input type="file" accept=".mmd,.mermaid">`, with no handle.

The pipeline runs: extension check → `stripHeaders` → `parseModel` → `validate` → `renderView` off-screen → `new DiagramView` → commit. Only the commit step replaces the shown SVG and the `OpenedDiagram`, and only if its open token is still the latest one. Any failure shows its message (or "could not be displayed") via `textContent` and leaves the screen as it was. The page has "Open" and "Fit" buttons, a `#message` region and a `#canvas` container. Background drag pans and the wheel zooms through `viewport.ts`.

- [ ] Write `e2e/smoke.spec.ts`, using `addInitScript` to delete `showOpenFilePicker` and `setInputFiles` on the input. It covers:
  - open `basic.mmd`: every node and edge is visible, with the diagram fitted;
  - drag node A by mouse: A's box and the end point of its edge move;
  - open `rounded.mmd` next: the message names the shape, and A is still at its dragged place;
  - `markup.mmd`: the message shows `<img` literally and no `img` element exists;
  - `init-directive.mmd` and `frontmatter.mmd` open.
- [ ] Add a test that stubs `renderView` to reject: the current diagram stays (AR-2).
- [ ] Add a test with two overlapping opens: the latter wins.
- [ ] Add a test with a stubbed `showOpenFilePicker` whose `requestPermission` returns `'denied'`: the file opens and a handle is kept (AC7).
- [ ] Implement until all of the above pass.

Test-first: yes — `smoke.spec.ts` fails because there is no Open control and no rendered node after `setInputFiles('tests/fixtures/basic.mmd')`.

---

## Negative constraints

- No saving, file rewrite or restore (NG1): no task writes to the handle. T8 only keeps it.
- No ontology editing, no undo, multi-select, snapping or keyboard moving: no task adds them.
- No other diagram types, subgraphs, styles or non-rectangular shapes: T4 refuses them, rounded included.
- No manual re-routing or bend points: T5 and T6 draw curves automatically only.
- No desktop app and no UI framework: plain TS on Vite.
- No Markdown or multi-diagram files: T2's extension check and T4's type check.
- No regex validation: T4 consumes `DiagramModel` only.
- A refused file never replaces the open diagram, and no partial diagram is shown: T8's single commit step.
- Unmoved edges keep Mermaid's drawing: T6 rewrites only attached edges.
