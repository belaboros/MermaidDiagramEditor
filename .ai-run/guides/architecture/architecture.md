# Architecture Guide

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: module boundaries, the open and save pipelines, and where new checks go; error-reporting and id conventions live in `.ai-run/guides/development/development-practices.md`, Mermaid and File System Access calls in `.ai-run/guides/integration/external-integrations.md`.

## Overview

A Vite browser app that opens a Mermaid flowchart file, renders it with Mermaid, lets the user drag nodes with edges redrawn as Bézier curves, and saves node positions into a comment block at the end of the same file. `createApp` builds the toolbar and canvas and runs the open pipeline; pure modules hold geometry, viewport and file-format logic.

| Part | What it holds | Start here |
|---|---|---|
| `src/main.ts` | entry: Mermaid init, test seam, `window.__mde` hook | `src/main.ts::hook` |
| `src/app.ts` | toolbar, open/save pipelines, pan and wheel zoom | `src/app.ts::createApp` |
| `src/mermaidAdapter.ts` | parse to `DiagramModel`, off-screen render with element maps | `src/mermaidAdapter.ts::renderView` |
| `src/mermaidSelectors.ts` | verified Mermaid 11.17.2 selectors and FlowDB shapes | `src/mermaidSelectors.ts::getFlowDb` |
| `src/view.ts` | node placement, edge redraw, pointer drag | `src/view.ts::DiagramView` |
| `src/geometry.ts` | border points, edge curves, fan offsets, path translation | `src/geometry.ts::edgeCurve` |
| `src/viewport.ts` | pan, zoom and fit math | `src/viewport.ts::fit` |
| `src/validate.ts` | refusal reasons and messages | `src/validate.ts::validate` |
| `src/layout.ts` | layout block writer and reader | `src/layout.ts::withLayout` |
| `src/fileOpen.ts` | picker or input open | `src/fileOpen.ts::openFile` |
| `src/fileSave.ts` | write through handle, download fallback | `src/fileSave.ts::saveToHandle` |

## Key abstractions

| Abstraction | What it is | Where |
|---|---|---|
| AppDeps | replaceable I/O and Mermaid functions of the app shell | `src/app.ts::AppDeps` |
| DiagramModel | parsed flowchart: nodes, edges by index, refusal flags | `src/model.ts::DiagramModel` |
| RenderedView | rendered SVG with node, edge and label lookups and dispose | `src/mermaidAdapter.ts::RenderedView` |
| OpenedDiagram | opened file: text, onDisk baseline, BOM/UTF-8 flags, handle, live positions | `src/positions.ts::OpenedDiagram` |
| DiagramView | moves nodes and redraws attached edges | `src/view.ts::DiagramView` |

## Structure and boundaries

### Rules
- R1. Put new coordinate, text or validation logic in a DOM-free module such as `src/viewport.ts` or `src/layout.ts` and call it from `src/view.ts` or `src/app.ts` (the DOM-free modules are unit-tested under Vitest + jsdom, which has no SVG layout). Evidence: `src/viewport.ts::zoomAt`
- R2. Add a new Mermaid DOM selector, id format or FlowDB shape to `src/mermaidSelectors.ts`, next to the spike-observed fact it depends on (its header ties each fact to the exact `mermaid` 11.17.2 pin). Evidence: `src/mermaidSelectors.ts::EDGE_PATH_SELECTOR`

### Constraints
| Do not | Do instead | Why | Evidence |
|---|---|---|---|
| Do not copy the inline `'g.root'` lookup in `src/mermaidAdapter.ts::renderView` | Export the selector from `src/mermaidSelectors.ts` like `NODE_SELECTOR` | the other Mermaid selectors live there with their spike facts | `src/mermaidAdapter.ts::renderView` |

## Patterns in use

### Rules
- R1. Make a new I/O or Mermaid dependency of the app shell a member of `AppDeps` with the real function as the default in `createApp` (e2e specs replace `renderView` through it to simulate failures). Evidence: `src/app.ts::AppDeps`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| wiring a replaceable dependency into the app shell | `src/app.ts::createApp` | merges `AppDeps` defaults with the caller's partial deps in one destructuring | `e2e/smoke.spec.ts` |

## Request flow

### Rules
- R1. Keep the open pipeline order extension check, `stripHeaders`, `parseModel`, `validate`, off-screen `renderView`, `DiagramView`, `commit`, and change `#canvas` only inside `commit` (a refused or failed open leaves the current diagram on screen, AR-2). Evidence: `src/app.ts::createApp`
- R2. After each `await` in `open`, return when `isLatest()` is false and call `dispose()` on a `RenderedView` already created, so an older open does not commit over a newer one. Evidence: `src/app.ts::isLatest`
- R3. Read node positions from `OpenedDiagram.positions` and change them through `DiagramView.placeNode` (the constructor clears and reseeds that object from the drawn centres, and `placeNode` writes it on each move, so it matches what is drawn). Evidence: `src/view.ts::DiagramView.placeNode`
- R4. Apply stored or pending positions with `placeNode` after `DiagramView` is built and before `commit`, skipping ids the parsed model does not hold (`placeNode` throws `Unknown node` for them). Evidence: `src/app.ts::open`, `src/view.ts::DiagramView.placeNode`
- R5. Show a Save outcome through `report`, which writes the message only while the saved diagram is still the shown one, and update `target.onDisk` rather than shared state after the write. Evidence: `src/app.ts::save`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| changing how a file is opened, validated or restored | `src/app.ts::open` | latest-token guard, off-screen render, restore and pending reapply before commit | `e2e/smoke.spec.ts` |
| changing what Save writes or reports | `src/app.ts::save` | not-UTF-8 refusal, download fallback, `SaveResult` switch, busy flag | `e2e/save.spec.ts` |

## Extension points

### Rules
- R1. Add a new open refusal as a `RefusalReason` member and a check in `validate`, keeping the tested order not-flowchart, subgraph, styling, linkstyle, click, shape; take any new flag from `buildFlowModel` in `src/mermaidAdapter.ts`. Evidence: `src/validate.ts::validate`, `src/mermaidAdapter.ts::buildFlowModel`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| adding an unsupported-construct refusal | `src/validate.ts::validate` | one `Refusal` per reason, message names the construct | `tests/validate.test.ts` |

## Examples

### Moving a node and redrawing its edges

Source: `src/view.ts::DiagramView.placeNode`

```ts
  placeNode(id: string, p: Point): void {
    const pl = this.nodePlacement.get(id);
    if (!pl) throw new Error(`Unknown node: ${id}`);
    moveTo(pl, p);
    this.opened.positions[id] = { x: p.x, y: p.y };

    for (const e of this.edgesOf.get(id) ?? []) {
      const path = this.view.edgeEl(e.index);
      const label = this.labelPlacement.get(e.index);
      const loop = this.selfLoops.get(e.index);
      if (loop) {
        const dx = p.x - loop.originalCentre.x;
        const dy = p.y - loop.originalCentre.y;
        path.setAttribute('d', translatePath(loop.originalD, dx, dy));
        if (label && loop.originalLabelCentre) {
          moveTo(label, { x: loop.originalLabelCentre.x + dx, y: loop.originalLabelCentre.y + dy });
        }
        continue;
      }
      const { d, mid } = edgeCurve(this.shape(e.from), this.shape(e.to), this.model.direction, this.fan.get(e.index) ?? 0);
```

## Common pitfalls

| Symptom | Cause | Fix | Evidence |
|---|---|---|---|
| A bug in DiagramView or restore shows `The diagram could not be displayed.` | `open` maps a throw after the extension check to `renderRefusal()` in one catch | debug with the e2e spec and the browser console; the message hides the real error | `src/app.ts::open` |
| Parallel edges A->B and B->A drawn on top of each other | fan offset applied along the chord normal, which flips with direction (fix 80761a9, CR-005) | negate the offset for edges against the sorted pair order, as the constructor does | `src/view.ts::DiagramView` |

## Quick reference

| Task | Do | Where |
|---|---|---|
| Refuse a new Mermaid construct | add a flag in buildFlowModel, a RefusalReason and a check in validate | `src/validate.ts::validate` |
| Add a toolbar button | create it in createApp next to openBtn/saveBtn/fitBtn and wire its click | `src/app.ts::createApp` |
| Change edge drawing | edit edgeCurve and its tests | `src/geometry.ts::edgeCurve` |
