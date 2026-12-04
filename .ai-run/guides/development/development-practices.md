# Development Practices

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: error reporting as values, async click handling, id conventions and the Mermaid pin; module boundaries live in `.ai-run/guides/architecture/architecture.md`, gate commands in `.ai-run/guides/quality-gates.md`.

## Overview

TypeScript in bundler mode with `verbatimModuleSyntax` and `erasableSyntaxOnly`; failures that callers branch on are returned as values, and user feedback is a single text message line.

| Part | What it holds | Start here |
|---|---|---|
| `src/fileSave.ts` | result-union error handling | `src/fileSave.ts::saveToHandle` |
| `src/mermaidAdapter.ts` | never-throw parse, throw-and-clean render | `src/mermaidAdapter.ts::parseModel` |
| `src/model.ts` | shared model types and constants | `src/model.ts::DiagramModel` |

## Code style

### Rules
- R1. Key nodes by Mermaid source id and edges by `ModelEdge.index` (the position in `getEdges()`); map rendered edges through their `data-id` with `edgeIndexFromPath` instead of rebuilding an `L_<start>_<end>_<n>` id. Evidence: `src/mermaidSelectors.ts::edgeIndexFromPath`, `src/model.ts::ModelEdge`
- R2. Compare a node shape with `PLAIN_RECT_SHAPE` and a diagram type with `FLOWCHART_TYPE` from `src/model.ts` instead of string literals (`buildFlowModel` normalises bare, `square` and `rect` vertices to that value). Evidence: `src/model.ts::PLAIN_RECT_SHAPE`, `src/mermaidAdapter.ts::buildFlowModel`

## Error handling

### Rules
- R1. When a caller has to branch on a parse or write failure, return a result union like `ParseResult` or `SaveResult`, catch inside the function and state `Never throws.` in its doc comment. Evidence: `src/fileSave.ts::saveToHandle`, `src/mermaidAdapter.ts::parseModel`
- R2. Remove DOM you created before rethrowing, as `renderView` removes its off-screen host in its `catch` (a failed render leaves nothing in `document.body`). Evidence: `src/mermaidAdapter.ts::renderView`

### Constraints
| Do not | Do instead | Why | Evidence |
|---|---|---|---|
| Let a writable stream stay open after a failed write | Call `writable?.abort()` in the `catch`, inside its own `try` | a half-written file must not be committed | `src/fileSave.ts::saveToHandle` |

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| writing a function that reports failure as a value | `src/fileSave.ts::saveToHandle` | permission, changed-on-disk and write failures mapped to `SaveResult` | `tests/fileSave.test.ts` |

## Async

### Rules
- R1. Make the File System Access permission request the first `await` of a click-triggered save, as `saveToHandle` does with `ensurePermission`, so the request still has the click's user activation. Evidence: `src/fileSave.ts::ensurePermission`
- R2. Guard a toolbar action that awaits I/O with a busy flag and the button's `disabled` state, as `save` does with `saving` and `updateSaveBtn`. Evidence: `src/app.ts::updateSaveBtn`

## Dependencies

### Rules
- R1. Change the `mermaid` dependency as an exact version only, then re-run `e2e/spike.spec.ts` and update the facts and constants in `src/mermaidSelectors.ts` (`BASE_EDGE_KEYS` in the adapter also lists 11.17.2 edge fields). Evidence: `package.json::mermaid`, `src/mermaidAdapter.ts::BASE_EDGE_KEYS`

## Examples

### Failure as a value

Source: `src/fileSave.ts::saveToHandle`

```ts
export async function saveToHandle(
  handle: FileSystemFileHandle,
  onDisk: { text: string; bom: boolean },
  text: string,
  bom: boolean,
): Promise<SaveResult> {
  if (!(await ensurePermission(handle as PermissionHandle))) return 'declined';
  let writable: FileSystemWritableFileStream | undefined;
  try {
    const current = decodeFile(await (await handle.getFile()).arrayBuffer());
    if (current.text !== onDisk.text || current.bom !== onDisk.bom) return 'changed';
    const createWritable = (handle as WritableHandle).createWritable;
    if (!createWritable) return 'failed';
    writable = await createWritable.call(handle);
    await writable.write((bom ? BOM : '') + text);
    await writable.close();
    return 'saved';
  } catch {
    try {
      await writable?.abort();
```

## Common pitfalls

| Symptom | Cause | Fix | Evidence |
|---|---|---|---|
| Save permission prompt does not appear | an await before requestPermission loses the click's user activation | keep `ensurePermission` as the first await in `saveToHandle` | `src/fileSave.ts::saveToHandle` |

## Quick reference

| Task | Do | Where |
|---|---|---|
| Add a refusal message | return a Refusal from validate.ts | `src/validate.ts::validate` |
| Add a Save outcome | extend SaveResult and the switch in save | `src/app.ts::save` |
| Upgrade Mermaid | change the exact pin, re-run the spike spec, update selector facts | `src/mermaidSelectors.ts::getFlowDb` |
