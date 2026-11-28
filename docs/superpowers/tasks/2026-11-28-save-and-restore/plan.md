# Save and Restore the Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Save writes every node position into a trailing `%% mde-layout` block of the opened `.mmd` file (in place via File System Access, download otherwise); opening restores it.

**Architecture:** Pure `src/layout.ts` (one scanner for writer and reader) and `src/decode.ts`; browser I/O in `src/fileSave.ts` behind `AppDeps`; `src/app.ts` adds restore, the Save button, `App.save()` and the pending arrangement. Extends child 1 on `feature/save-and-restore`.

**Tech Stack:** Vite 8, TypeScript 7, mermaid 11.17.2, Vitest 5 (jsdom), Playwright 1.65 (Chromium).

**Spec:** `docs/superpowers/tasks/2026-11-28-save-and-restore/spec.md` (exact message strings and block grammar live there; copy them verbatim).

Commit per task using the repository's existing convention.

## Global Constraints

- Messages via `say` (`textContent`) only; strings verbatim from spec Behaviour 5–6.
- Block lines never start `%%{`; numbers match `-?[0-9]+(\.[0-9]+)?`, rounded to 1 decimal.
- No new runtime dependencies. FSA cast types live in one shared module.

## Review Focus

- Node id containing spaces or digits (`a b 1`) — split from the right; round-trips (Task 1).
- Stored id `__proto__` / `toString` — ignored, open succeeds (Task 1 Map, Task 4).
- Save clicked twice quickly with a slow `createWritable` — one write, second click ignored (Task 5).
- Open of another file while a Save is pending — the new file's `onDisk` is untouched (Task 5).
- CRLF file without final line break — block uses CRLF and strips back to identical bytes (Task 1).

---

### Task 1: Layout block writer/reader

**Files:** Create `src/layout.ts`, `tests/layout.test.ts`.

**Interfaces:** Produces `withLayout(text: string, positions: Positions): string`, `readLayout(text: string): Map<string, Point>`, internal `findBlock(text): {start: number} | null` (start = index of the block's leading line break; used by both).

Test-first: yes — `withLayout` on `basic.mmd` text appends `\n%% mde-layout begin v1\n%% A 10.5 -3\n…%% mde-layout end\n`-style block and `readLayout` of the result returns the same Map; currently fails (module missing).

- [ ] Write tests covering: round-trip; saving twice identical; LF default / CRLF taken from first break; no final line break (removing the block yields original bytes); ids with spaces; rounding to 1 decimal; AC9 cases kept byte-for-byte and not read (unterminated begin, stray end, non-entry line, `NaN`/`Infinity`/`1e5` between markers, text after end); trailing spaces on marker lines accepted; `__proto__` id returned as a Map key, never on a prototype; `readLayout` never throws.
- [ ] Run `npx vitest run tests/layout.test.ts` — FAIL.
- [ ] Implement per spec "Layout block" grammar: anchor at end of text, scan lines backwards from an optional final break to `%% mde-layout end`, entries, `%% mde-layout begin v1`, and its preceding break; anything else → no block.
- [ ] Run tests — PASS.

### Task 2: Strict UTF-8 read and opened-diagram fields

**Files:** Create `src/decode.ts`, `src/fsa.ts`, `tests/decode.test.ts`, fixtures `tests/fixtures/bom.mmd`, `tests/fixtures/latin1.mmd`, `tests/fixtures/crlf-comments.mmd`; Modify `src/fileOpen.ts:1-12,35-36,52`, `src/positions.ts:7-12`, `src/app.ts:136-137`.

**Interfaces:** Produces `decodeFile(bytes: ArrayBuffer): {text: string; bom: boolean; utf8: boolean}`; `PickedFile` gains optional `bom?: boolean; utf8?: boolean` (absent = `false`/`true`, so existing `app.open({name,text})` callers keep working); `OpenedDiagram` gains `onDisk: string; bom: boolean; utf8: boolean`; `src/fsa.ts` exports `PermissionHandle` (with `queryPermission`, `requestPermission`), `PickerWindow`, `WritableHandle` (`createWritable`), moved from `fileOpen.ts:7-12`.

Test-first: yes — `decodeFile` of `EF BB BF 41` returns `{text:'A', bom:true, utf8:true}` and of Latin-1 `E4` returns `utf8:false` without throwing; fails (module missing).

- [ ] Tests: BOM, plain UTF-8, invalid bytes (falls back to non-fatal decode, `utf8:false`).
- [ ] Implement with `TextDecoder('utf-8', {fatal: true, ignoreBOM: true})`, strip a leading `﻿` into `bom`; on throw decode non-fatally. `fileOpen.ts` reads `await file.arrayBuffer()` on both paths and returns the decoded fields. `app.ts:136` sets `onDisk: file.text`, `bom`, `utf8`. Rendered text stays the BOM-less `text`.
- [ ] Run `npx vitest run` — PASS.

### Task 3: Save I/O module

**Files:** Create `src/fileSave.ts`, `tests/fileSave.test.ts`.

**Interfaces:** Consumes `decodeFile`, `fsa.ts` types. Produces `saveToHandle(handle: FileSystemFileHandle, onDisk: {text: string; bom: boolean}, text: string, bom: boolean): Promise<'saved' | 'declined' | 'changed' | 'failed'>` and `download(name: string, text: string, bom: boolean): void` (throws if it cannot start).

Test-first: yes — with a fake handle whose `queryPermission` returns `'prompt'` and `requestPermission` `'denied'`, `saveToHandle` resolves `'declined'` and never calls `getFile`/`createWritable`; fails (module missing).

- [ ] Tests: granted + unchanged → writes `(bom?'﻿':'')+text`, closes, `'saved'`; disk text differs → `'changed'`, no write; `getFile` rejects → `'failed'`; `write` rejects → `abort()` called, `'failed'`; `download` creates an `<a download=name>` with a Blob URL and clicks it.
- [ ] Implement: permission query/request is the first await (needs user activation); then `getFile` + `decodeFile` compare to `onDisk`; then `createWritable`/`write`/`close`, `abort` on error. `download` revokes the URL on a `setTimeout`, not synchronously.
- [ ] Run `npx vitest run tests/fileSave.test.ts` — PASS.

### Task 4: Restore on open

**Files:** Modify `src/app.ts:136-139`; Create `e2e/restore.spec.ts`, fixture `tests/fixtures/saved-layout.mmd` (block with one stale id and one node missing).

**Interfaces:** Consumes `readLayout`.

Test-first: yes — opening `saved-layout.mmd` via `__mde.app.open` gives `current().positions` equal to the stored values for stored ids that exist, Mermaid centres for the others, and no message; fails (no restore).

- [ ] Between `new DiagramView` (`:138`) and `commit` (`:139`): build a `Set` of `parsed.model.nodes` ids and `dv.placeNode(id, p)` for each `readLayout(file.text)` entry in the set.
- [ ] Also cover `__proto__` and AC9 marker files opening without restore or error.
- [ ] Run `npx playwright test e2e/restore.spec.ts` — PASS.

### Task 5: Save button and `App.save()`

**Files:** Modify `src/app.ts:9-23,50-61,196-202`; Create `e2e/save.spec.ts`.

**Interfaces:** Consumes Task 3 via `AppDeps.saveToHandle` and `AppDeps.download`. Produces `App.save(): Promise<void>`; `AppDeps` gains those two fields.

Test-first: yes — with a stubbed handle (`addInitScript`, recording writes), drag a node, `app.save()`, then the recorded bytes stripped of the block equal the fixture and `#message` is `Saved "basic.mmd".`; fails (no `save`).

- [ ] Add a `Save` button after Open, disabled while no diagram is shown or a save is in flight; click → `save()`.
- [ ] `save()`: return if in flight; capture `target = shown.opened` and a copy of its positions; `!utf8` → not-UTF-8 message, nothing written; handle → `saveToHandle(handle, {text: target.onDisk, bom}, withLayout(target.text, positions), bom)` and map results to spec messages; on `'saved'` set `target.onDisk` to the written text; no handle → `download(name, withLayout(target.text, positions), bom)`, could-not-be-written message if it throws.
- [ ] e2e cases: AC1 (one write, same handle), AC2/AC3 (save → reopen written text → positions within 0.1, renders), AC4 (front-matter, directive, comments, CRLF, BOM, no final break; second save one block), AC6 declined, AC7 download via `page.waitForEvent('download')` with `suggestedFilename()` = opened name, AC10 latin1, AC11 failing `createWritable` then a successful save, delayed `createWritable` double click, open during pending save.
- [ ] Run `npx playwright test e2e/save.spec.ts` — PASS.

### Task 6: Pending arrangement after a changed-on-disk refusal

**Files:** Modify `src/app.ts` (state, `save()` `'changed'` branch, open pipeline after restore); extend `e2e/save.spec.ts`.

**Interfaces:** Consumes Task 4 restore, Task 5 `save()`. Internal `pending: {handle: FileSystemFileHandle; positions: Positions} | null`.

Test-first: yes — stub disk text changed (one node added), drag, save → changed-on-disk message; reopen same stub handle (`isSameEntry` true) → dragged positions restored for surviving ids, new node auto-placed, message `Reapplied your unsaved arrangement to "<name>".`; fails (no pending).

- [ ] On `'changed'`: set `pending` to the captured handle and positions copy.
- [ ] In open, after restore and before commit: if `pending` and `file.handle` and `await pending.handle.isSameEntry(file.handle)` (re-check `isLatest`), `placeNode` each pending id in the node-id Set. After commit, clear `pending` (any successful open) and show the reapplied message when applied.
- [ ] Test the other-file case: opening a different handle discards `pending` (no reapply on a later reopen).
- [ ] Run `npx playwright test e2e/save.spec.ts` — PASS.
