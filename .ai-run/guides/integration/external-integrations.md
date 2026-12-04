# External Integrations

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: Mermaid parse/render and the browser File System Access API; the open and save pipelines that call them live in `.ai-run/guides/architecture/architecture.md`, the stored file format in `.ai-run/guides/data/layout-file-format.md`.

## Overview

Two external surfaces: the `mermaid` package (parse via `getDiagramFromText`, render via `mermaid.render`) and the browser File System Access API, with an `<input type=file>` and Blob download fallback for browsers without it.

| Part | What it holds | Start here |
|---|---|---|
| `src/mermaidAdapter.ts` | Mermaid calls | `src/mermaidAdapter.ts::ensureInitialized` |
| `src/mermaidSelectors.ts` | Mermaid internals per version | `src/mermaidSelectors.ts::sourceIdFromNodeDomId` |
| `src/fsa.ts` | File System Access typings | `src/fsa.ts::PermissionHandle` |
| `src/fileOpen.ts` | open with or without the API | `src/fileOpen.ts::openFile` |
| `src/fileSave.ts` | write and download | `src/fileSave.ts::download` |

## Integrated services

### Rules
- R1. Add a Mermaid parse or render call inside `src/mermaidAdapter.ts` after `ensureInitialized()`, as `parseModel` and `renderView` do (it applies `securityLevel: 'strict'` and `suppressErrorRendering: true` once). Evidence: `src/mermaidAdapter.ts::ensureInitialized`
- R2. Mermaid is initialised in two places: `src/main.ts` calls `mermaid.initialize` at load without `suppressErrorRendering`, and `ensureInitialized` in `src/mermaidAdapter.ts` re-initialises it with `suppressErrorRendering: true` on the first `parseModel` or `renderView`; keep both, because `e2e/spike.spec.ts` calls Mermaid through `window.__mde` before any adapter call, and treat the adapter's config as the one in force after that first call. Evidence: `src/mermaidAdapter.ts::ensureInitialized`, `src/main.ts::mermaid`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| Mermaid (`mermaid` npm package, parse and render) | `src/mermaidAdapter.ts::parseModel` | the one parse entry; maps FlowDB to `DiagramModel` | `tests/mermaidAdapter.test.ts` |
| File System Access API (open picker, permission, writable) | `src/fileSave.ts::saveToHandle` | permission, baseline re-read, write and abort in one function | `tests/fileSave.test.ts` |

## Client construction

### Rules
- R1. Declare File System Access shapes missing from lib.dom in `src/fsa.ts` as optional members (`PermissionHandle`, `WritableHandle`, `PickerWindow`) and check each method before calling it. Evidence: `src/fsa.ts::PermissionHandle`, `src/fileSave.ts::ensurePermission`
- R2. Feature-detect `showOpenFilePicker` and fall back to the hidden `<input type="file">` path, which returns no handle; code that writes must handle `handle` being absent (Save then downloads). Evidence: `src/fileOpen.ts::openFile`, `src/app.ts::save`

## Resilience

### Rules
- R1. Before writing through a handle, re-read the file and compare text and BOM with the `onDisk` baseline; on a mismatch return `'changed'` without writing. Evidence: `src/fileSave.ts::saveToHandle`
- R2. Revoke a download Blob URL after `REVOKE_DELAY_MS`, not right after `click()` (fix fb29a52: Safari and Firefox fetch the blob after `click()` returns). Evidence: `src/fileSave.ts::download`

### Constraints
| Do not | Do instead | Why | Evidence |
|---|---|---|---|
| Treat a declined or failed `requestPermission` at open as an open failure | Keep the handle and open the file read-only, as `openFile` does | the permission is asked again on Save | `src/fileOpen.ts::openFile` |

## Testing integrations

### Rules
- R1. Test Mermaid parsing in Vitest (`getDiagramFromText` runs under jsdom) and Mermaid rendering in Playwright, where the SVG is laid out. Evidence: `tests/mermaidAdapter.test.ts::model`, `e2e/view.spec.ts::open`

## Examples

### Mapping rendered nodes to source ids

Source: `src/mermaidSelectors.ts::sourceIdFromNodeDomId`

```ts
export function sourceIdFromNodeDomId(domId: string, renderId: string): string | null {
  const m = new RegExp(`^${escapeRegExp(renderId)}-flowchart-(.+)-\\d+$`).exec(domId);
  return m ? m[1] : null;
}
```

## Common pitfalls

| Symptom | Cause | Fix | Evidence |
|---|---|---|---|
| Download fails in Safari or Firefox | Blob URL revoked right after click (fix fb29a52, CR-002) | revoke after REVOKE_DELAY_MS | `src/fileSave.ts::download` |
| Render failure leaves an error SVG in the page | Mermaid without suppressErrorRendering leaves div#d<renderId> | initialise through ensureInitialized | `src/mermaidAdapter.ts::ensureInitialized` |

## Quick reference

| Task | Do | Where |
|---|---|---|
| Read a new FlowDB field | add it to FlowVertexLike/FlowEdgeLike and map it in buildFlowModel | `src/mermaidSelectors.ts::FlowEdgeLike` |
| Support a new picker file type | extend the accept lists and hasAcceptedExtension | `src/fileOpen.ts::openFile` |
| Change the write path | edit saveToHandle and its unit tests | `src/fileSave.ts::saveToHandle` |
