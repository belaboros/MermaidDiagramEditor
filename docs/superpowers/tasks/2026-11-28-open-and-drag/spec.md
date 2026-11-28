# Open a Mermaid Flowchart and Drag Its Shapes — Spec

**Date**: 2026-11-28 · **Story**: ./story.md · **Size**: L (25/36, complexity-assessment.json)

## Intent

An ontology author opens a `.mmd` flowchart in the browser, sees Mermaid's automatic layout, and drags shapes into a readable arrangement, panning and zooming on large diagrams. Positions live only in memory. The sibling child `save-and-restore` will write them back into the opened file, so this child keeps the file handle and a position map ready for it.

Context: the repo is greenfield. It has no code, tests or conventions (technical-analysis.md §2). This child also creates the project scaffold and test setup (§6).

## Approaches

- **A. Make Mermaid's own SVG interactive (chosen).** Render with `mermaid.render`, read each node's box from the SVG, move node groups when dragged, and redraw only the paths of edges attached to a moved node. Untouched edges keep Mermaid's drawing, which the user asked for. Cost: it depends on Mermaid's internal SVG structure (ids/classes), so the Mermaid version is pinned and this knowledge sits in one adapter module.
- B. Parse with Mermaid, then draw our own SVG from its layout data. Rejected: we would have to rebuild labels, markers and line styles, and AC1 fidelity would suffer.
- C. Write our own parser and layout (dagre/elk). Rejected: the start layout would no longer be Mermaid's (story D3).

## Behaviour

**Opening.** An "Open" button uses `showOpenFilePicker` (types `.mmd`, `.mermaid`) and requests `readwrite` permission. It keeps the `FileSystemFileHandle`. Browsers without the API fall back to `<input type="file" accept=".mmd,.mermaid">` with no handle. A chosen file with another extension is refused with a message. The original text is kept unchanged. Rendering uses a copy with any leading front-matter (`---…---`) and `%%{…}%%` directives removed, so theme and config headers are ignored. `%%` comments are allowed.

**Validation, before anything is shown.** A file is refused, each case with its own clear message, when:
- Mermaid's parse fails (not valid Mermaid);
- the diagram type is not `flowchart`/`graph`;
- the parsed flowchart has subgraphs;
- it has `style`, `classDef`, `class` or `:::` styling;
- it uses `linkStyle` or edge styling/animation properties;
- it has `click`/link/tooltip handlers;
- any node shape is not a plain rectangle.

A plain rectangle is a bare id, `id[text]`, or `@{ shape: rect }`. Rounded `( )`, stadium, circle, rhombus and every other shape count as non-rectangular. The checks run on Mermaid's parsed model, not on regexes over the text. A refused file never replaces the diagram already on screen and never shows a partial diagram (story AC4, AC5).

**Rendering.** `mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' })`, with the `mermaid` version pinned. Every node and relation is shown with its label, arrow direction and line style, laid out by Mermaid (story AC1). The initial view fits the whole diagram to the window. A "Fit" button returns to that view.

**Viewport.** Dragging the background pans. The wheel zooms around the pointer, clamped to 10%–400%: zoom never goes below 10%, except the fit scale for diagrams that do not fit at 10%, which then becomes the floor. The diagram area is unbounded, so every part can be brought into view and a shape can be dropped anywhere (story AC3).

**Dragging.** Pointer-down on a shape starts a drag (pointer capture). The shape follows the pointer in diagram units, at any zoom, and stays where it is released. Overlapping other shapes is allowed. On every move, each edge attached to the shape is redrawn as a smooth curve (cubic Bézier) from the source's rectangle border to the target's rectangle border. The curve's end tangents follow the diagram's flow direction, which gives a look close to Mermaid's. The path keeps its original class and arrow markers, so line style and arrowheads are unchanged. The edge label moves to the curve's midpoint. Once an edge is redrawn it stays in the redrawn style. A self-loop moves rigidly with its node. Several edges between the same pair are fanned apart by a small perpendicular offset (story AC2).

**Position map** (new shape, the hand-off to `save-and-restore`):

```ts
type Point = { x: number; y: number };          // centre, diagram units
type Positions = Record<string, Point>;         // keyed by Mermaid node id
interface OpenedDiagram { name: string; text: string; handle?: FileSystemFileHandle; positions: Positions }
```

It is seeded from Mermaid's layout on open, updated on drop, and JSON-serialisable.

## Acceptance Criteria

- AC1: Opening a valid `.mmd`/`.mermaid` flowchart shows every node and relation, labelled or not, with its label, arrow direction and line style, in Mermaid's automatic layout, fitted to the window (story AC1).
- AC2: A dragged shape stays where it is dropped. Every attached relation line follows as a smooth border-to-border curve with its arrowheads, line style and label, and stays connected during and after the drag. Lines not attached to a moved shape keep Mermaid's drawing (story AC2).
- AC3: Background drag pans, the wheel zooms around the pointer, and "Fit" restores the whole-diagram view. Every part of a diagram larger than the window can be brought into view, and a shape can be dropped anywhere in the diagram area (story AC3).
- AC4: A file that is not valid Mermaid, is not a flowchart/graph, has the wrong extension, or uses subgraphs, style/class colouring, `linkStyle`, click/link handlers or non-rectangular shapes is refused with a message naming the reason. No partial diagram is shown (story AC4).
- AC5: When a diagram is open and a refused file is chosen, the message is shown and the open diagram, including any positions already dragged, is unchanged (story AC5).
- AC6: A file with a `%%{init}%%` directive or front-matter opens and renders with the header ignored. `%%` comments do not cause a refusal.
- AC7: In Chrome/Edge the open keeps a readwrite file handle. In other browsers the plain picker opens the file without a handle.
- AC8: `positions` holds the centre of every node in diagram units, keyed by node id, and is updated on drop.
- AC9: Vitest unit tests cover validation (each refusal case), header stripping, curve/border geometry and the position map. A Playwright smoke test in Chromium opens a sample file, drags a node and checks that the node and its attached edge end moved.

## Non-goals

- Saving positions, rewriting the file, or restoring positions on reopen (story NG1).
- Editing the ontology: adding, renaming or deleting nodes or relations (story NG2).
- Diagram types other than flowchart/graph, subgraphs, styles/colours, and non-rectangular node shapes (story NG3).
- Manual re-routing of relation lines or bend points. Redrawn lines may cross other shapes (story NG4).
- A desktop or installable application (story NG5).
- Markdown files with fenced mermaid blocks, or several diagrams in one file.
- Undo/redo, multi-select, snapping or keyboard moving.
- A UI framework.

## Decisions

- Make Mermaid's rendered SVG interactive over drawing our own SVG from parsed data — how is the drag canvas built.
- Smooth border-to-border curves for moved edges, with unmoved edges keeping Mermaid's drawing, over straight lines — how redrawn lines look — user
- File System Access picker with readwrite handle and a plain-picker fallback over the plain picker only — how a file is opened — user
- Refuse `linkStyle` and click/link handlers, and ignore theme/config headers, over refusing headers — which extra syntax is accepted — user
- Only `.mmd`/`.mermaid` files with one flowchart, over also reading Markdown — which files count — user
- Fit-to-window start view plus a "Fit" button over a 100% start — starting zoom — user
- TypeScript + Vite + Vitest with no UI framework, a Playwright smoke test and `mermaid` with `securityLevel: 'strict'`, over other stacks — how it is built — user
- An in-memory position map of node-id centres in diagram units over storing positions on DOM nodes only — what save-and-restore builds on — user
- Pan by background drag and wheel zoom around the pointer over scrollbars or zoom buttons — how the viewport is navigated — user
- Rounded and every other non-`[ ]` shape refused over accepting rounded rectangles — what "rectangle" means for story NG3.
- Validation runs on Mermaid's parsed model over text regexes — how refusals are detected.
- Zoom clamped to 10%–400% over unlimited zoom — viewport limits. Amended (plan AR-9, code review CR-008): never below 10%, except the fit scale for diagrams that do not fit at 10%.
- Self-loops move rigidly and parallel edges are fanned over drawing them on top of each other — edge cases of redrawn lines.

## Open risks / left to the builder

- Mermaid's SVG ids/classes for nodes, edges and edge labels are internal. Planning should start with a short spike on the pinned version that confirms node boxes and the edge-to-endpoint mapping can be read (story D3).
- Detecting the diagram type, subgraphs, classes and shapes depends on Mermaid's parser/db API for the pinned version.
- No sample ontology file exists. The builder writes test fixtures.
