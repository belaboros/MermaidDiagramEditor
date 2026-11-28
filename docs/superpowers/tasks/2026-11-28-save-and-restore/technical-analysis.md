# Technical Research

**Task**: layout persistence save file-system-access restore positions headers
**Generated**: 2026-11-28
**Research path**: filesystem

---

## 1. Original Context

Implement the approved story at /Users/belaboros/_LOCAL_WORK/EPAM-SoftwareFactory/MermaidDiagramEditor/docs/superpowers/tasks/2026-11-28-save-and-restore/story.md — child 2 of the browser Mermaid ontology layout editor. "Save" writes the current node positions into a %% comment block (not a %%{ }%% directive) inside the opened .mmd file and rewrites the opened file in place via the File System Access handle kept at open (Chrome/Edge; permission decline handled), with a same-name download fallback in other browsers; all other file text (front-matter, directives, diagram) must round-trip unchanged and an earlier layout block is replaced, never duplicated; reopening restores stored positions and tolerates stale entries (missing/extra node ids). Child 1 (open-and-drag) is already implemented on this branch: Vite + TypeScript app in src/ (app.ts, fileOpen.ts, headers.ts, mermaidAdapter.ts, positions.ts, view.ts, viewport.ts, geometry.ts, validate.ts), Vitest tests/ and Playwright e2e/. Its spec is docs/superpowers/tasks/2026-11-28-open-and-drag/spec.md.

---

## 2. Codebase Findings

Project: Vite 8 + TypeScript 7 browser app, single runtime dep `mermaid@11.17.2` (pinned); dev deps vitest 5 (jsdom), @playwright/test 1.65. No git repo. Top-level: `src/ tests/ e2e/ docs/ index.html vite.config.ts playwright.config.ts`.

### Existing Implementations

**Purpose A — hold the current positions of every shape (what Save writes)**
- `src/positions.ts:5` `Positions = Record<string, Point>` — centre of each node in root user space (`g.root`), keyed by Mermaid source id; `OpenedDiagram {name, text, handle?, positions}` at `:7`. Documented as the hand-off to this child (open-and-drag spec, "Position map"). JSON-serialisable (`tests/positions.test.ts`).
- `src/view.ts:72-74` DiagramView constructor seeds `opened.positions` from Mermaid's drawn centres for every model node, **clearing any existing keys first** (`delete` loop, then `Object.assign`). So positions always equal exactly the current model's node ids.
- `src/view.ts:112-117` `placeNode(id, p)` — public; moves node, writes `positions[id]`, redraws attached edges (Bézier, fan offsets, self-loops rigid). Throws `Unknown node` for an id not in the model (`e2e/view.spec.ts:99`).
- Consumers of `positions`: `view.ts:106,116,160`; `app.ts:200` `current()`; `e2e/smoke.spec.ts:104,110`; `e2e/view.spec.ts:38-134`.

**Purpose B — keep the opened file's text and write target**
- `src/app.ts:136-137` builds `OpenedDiagram` with `text: file.text` (original, unstripped) and `handle` when present. Stored in private `shown.opened` (`app.ts:29,101`); exposed via `App.current()`.
- `src/fileOpen.ts:19-37` `openFile()` — `showOpenFilePicker` with `.mmd/.mermaid`, then `requestPermission?.({mode:'readwrite'})`; decline/throw is swallowed and the file still opens with the handle. Fallback `<input type=file>` (`:39-60`) yields no handle. Header comment: "Never writes."
- Write to a handle (`createWritable`), `queryPermission`, Blob/`createObjectURL` download: **none found** (grepped `src/ e2e/ tests/`).

**Purpose C — separate headers from diagram text / treat `%%` lines**
- `src/headers.ts:1-6` `stripHeaders` — removes a leading front-matter (`FRONT_MATTER`, tolerates leading whitespace, CRLF) and every `%%{…}%%` directive anywhere (`DIRECTIVE`, global, multiline). Leaves `%%` comments in place (`tests/headers.test.ts` "keeps %% comments"). Output feeds Mermaid only; original text untouched.
- Consumers: `app.ts:124`, `main.ts:26` (`__mde.stripHeaders`), `e2e/view.spec.ts:14,150`, `tests/mermaidAdapter.test.ts:12`.
- Mermaid itself (`node_modules/mermaid/dist/mermaid.core.mjs:967-969`): `cleanupComments = text.replace(/^\s*%%(?!{)[^\n]+\n?/gm, "").trimStart()`, run after front-matter and directive removal in `preprocessDiagram` (`:1036-1047`), after `cleanupText` normalises `\r\n` → `\n` (`:1004`). Rules: a line is a comment only if `%%` is **not followed by `{`** and has **at least one more character** (`[^\n]+`); a bare `%%` line is not removed by this step.
- Parser/emitter of a layout block, or any reading of stored positions on open: **none found** (grepped `layout`, `%%`, `positions` in `src/`).

**Purpose D — tell the user the outcome**
- `app.ts:69-71` `say(text)` writes `#message` via `textContent` (AR-3: never innerHTML). Toolbar built in `app.ts:50-61` (Open, Fit, message); no Save button.

### Decisions Already in the Code
- Positions are root-user-space centres, not translate offsets or screen coords (`positions.ts:4`, `view.ts:26-39`); restore would be in the same units only if Mermaid's re-render places `g.root` the same way. Reason: open-and-drag spec decision "in-memory position map … over storing positions on DOM nodes".
- Pipeline order fixed in `app.ts:38-40`: extension → stripHeaders → parseModel → validate → renderView → DiagramView → commit; only commit touches the screen, latest-open token (`app.ts:113-114`). Convention for async ops: token guard + `fail()` only if latest.
- Handle requested `readwrite` at open, refusal not fatal (`fileOpen.ts:30-34`); alternative (fail open on refusal) rejected — open-and-drag spec decision line 75.
- Dependency injection via `AppDeps` partial overrides (`app.ts:9-13,42-48`) — the convention for swapping browser/Mermaid seams in tests; `main.ts:17-24` e2e seam `__mdeTest.wrapRenderView`.
- Messages are plain-text constants or built in `validate.ts` (`Refusal`), shown with `say`.

### Task Statements Checked Against the Code
- "handle kept at open" — **holds** (`app.ts:137`, `fileOpen.ts:36`; e2e `smoke.spec.ts:229-258`).
- "%% comment block (not a %%{ }%% directive)" Mermaid ignores — **holds** for lines `%%` + non-`{` + ≥1 char (`mermaid.core.mjs:968`); a line beginning `%%{` would be treated as a directive (`headers.ts:2` and Mermaid `removeDirectives`). Other Mermaid tools/versions: **unverified** beyond the pinned 11.17.2.
- "front-matter, directives … round-trip unchanged" — `OpenedDiagram.text` keeps the unmodified original (`app.ts:136`); `stripHeaders` never mutates (`headers.test.ts:40-45`). Holds as available input.
- "reopening restores … tolerates stale entries" — **keeps** the DiagramView seeding mechanism (`view.ts:72-74`) in place; it clears positions and seeds from Mermaid; `placeNode` throws on unknown ids (`view.ts:114`).
- "Child 1 already implemented … files listed" — **holds**; also present but unlisted: `main.ts`, `model.ts`, `mermaidSelectors.ts`.
- "permission decline handled" — at open, holds (swallowed). At save time: no code exists.

### Consumers of Changed Contracts
- `OpenedDiagram` (`positions.ts:7`): `app.ts:4,21,29,87,136`, `view.ts:4,50,59`, e2e via `__mde.app.current()`. Any added field is read by none of these today.
- `App` interface (`app.ts:15-23`): `main.ts:9,30`, all `e2e/smoke.spec.ts` tests via `window.__mde.app`.
- `DiagramView` constructor (`view.ts:59`): `app.ts:138`, `e2e/view.spec.ts` (direct construction, expects positions equal drawn centres at `:40-43`).
- `stripHeaders` / `headers.ts`: consumers listed under Purpose C; `validate.ts:1` imports `hasAcceptedExtension` from the same module.
- `#toolbar` children: `e2e` locates buttons by role/name (`getByRole('button', {name:'Open'})`).

### Architecture and Layers Affected
- UI shell: `app.ts` (toolbar, message, open pipeline), `index.html` styles.
- View: `view.ts` (`DiagramView`, `placeNode`, seeding).
- Pure model/text: `positions.ts`, `headers.ts` (pure, unit-tested).
- Browser I/O: `fileOpen.ts` (FSA picker, input fallback).
- Mermaid adapter: `mermaidAdapter.ts` (parse/render; renders `stripped`, which still contains `%%` comments).

### Integration Points
- File System Access API (`showOpenFilePicker`, `FileSystemFileHandle.requestPermission`); typed locally via `PermissionHandle`/`PickerWindow` casts (`fileOpen.ts:7-12`) since lib DOM lacks them.
- Mermaid 11.17.2 `getDiagramFromText`/`render` (`mermaidAdapter.ts:80,118`), strict security level (`main.ts:11`).

### Patterns and Conventions
- Small pure modules with Vitest unit tests; DOM/Mermaid behaviour tested in Playwright through `window.__mde`.
- Browser API capability check by `typeof w.fn !== 'function'` (`fileOpen.ts:21`).
- `textContent` only for user-visible strings containing file text.

---

## 3. Documentation Findings

### Guides and Architecture Docs
No `.ai-run/guides/`. Relevant docs: parent `docs/stories/2026-11-28-mermaid-shape-repositioning/story.md` (D6, D9, D10, D14 = child D1-D4; parent AC7/AC11), open-and-drag `spec.md` "Position map" section.

### Architectural Decisions
- Parent D6: positions in a comment block Mermaid ignores. D10: block replaced, front-matter/directives unchanged. D9: Chrome/Edge in place, others download. D14: Save only.
- Code-level AR markers: AR-2 (render failure keeps current diagram, `smoke.spec.ts:179`), AR-3 (`app.ts:70`). No TODO/HACK in `src/`.

### Derived Conventions
Deps injection via `AppDeps`; "latest wins" token for async; pure text functions return new strings without mutating input.

---

## 4. Testing Landscape

### Existing Coverage
- `tests/headers.test.ts` — front-matter (incl. CRLF, leading blanks), single/multi-line/mid-document directives, `%%` comments kept, no mutation.
- `tests/positions.test.ts` — seeding, JSON round-trip, copying.
- `e2e/smoke.spec.ts` — open via input (FSA deleted) and via stubbed picker/handle (`requestPermission` returning `denied`/`granted`/throwing); drag; refusals keep diagram.
- `e2e/view.spec.ts` — seeding equals drawn centres, `placeNode`, self-loop, unknown id throws.
- Fixtures: `tests/fixtures/*.mmd` incl. `frontmatter.mmd`, `init-directive.mmd`, `basic.mmd` (4 nodes, labelled, self-loop, double edge).

### Testing Framework and Patterns
Vitest (jsdom, `tests/**/*.test.ts`); Playwright Chromium only, builds then `vite preview` on 4317. FSA stubbed with plain objects in `addInitScript` (`smoke.spec.ts:231-247,263-280`) — stubs have `getFile`, `requestPermission`, `queryPermission`; no `createWritable`.

### Coverage Gaps
- No tests (and no code) for writing files, downloads, layout-block parsing/serialising, restore on open, stale ids.
- No fixture containing `%%` comments or a pre-existing layout block; no CRLF fixture file.
- Only Chromium project in Playwright; non-FSA browsers simulated by deleting `showOpenFilePicker`.

---

## 5. Configuration and Environment

### Environment Variables
None used (no `import.meta.env` in `src/`).

### Configuration Files
`vite.config.ts` (chunk size, Vitest jsdom), `playwright.config.ts` (chromium, webServer build+preview), `tsconfig.json` (lib ES2023+DOM, `noUnusedLocals`, `erasableSyntaxOnly`, includes `src` only).

### Feature Flags and Deployment Concerns
No flags. FSA requires a secure context (localhost preview qualifies). No secrets.

---

## 6. Risk Indicators

- Mermaid comment rule (`mermaid.core.mjs:968`): `%%{` prefix makes a line a directive; bare `%%` is not stripped by `cleanupComments`. A block format that violates either would change rendering (AC3).
- Mermaid normalises CRLF before parsing, but byte-exact round-trip (AC4) depends on the editor's own text handling; no CRLF fixture exists.
- `view.ts:72-74` clears and reseeds positions on construction; `placeNode` throws on unknown ids (`view.ts:114`). Restore and stale-id tolerance keep this mechanism in place (see Task Statements).
- Speculative: restored coordinates are root-user-space centres; whether Mermaid's re-render of the saved text yields the same root coordinate frame is untested.
- Speculative: node ids are arbitrary Mermaid source ids (e.g. `node-2`); a serialised block must survive ids containing characters meaningful to whatever format is chosen.
- `fileOpen.ts` permission state at save time is unknown: open swallows a decline, so a handle can exist without write permission (`smoke.spec.ts:229`).
- FSA write APIs are untyped in lib DOM; existing code uses local cast types (`fileOpen.ts:7-12`).
- e2e stubs lack `createWritable`; Playwright covers Chromium only.
- `app.ts` holds `shown` privately; `App` interface exposes no save path today (consumers: `main.ts`, all smoke e2e).

---

## 7. Summary for Complexity Assessment

Child 1 left a deliberate hand-off: `OpenedDiagram` (`positions.ts`) carries the unmodified original text, the optional FSA handle (requested readwrite at open, refusal tolerated), and a live position map of root-space node centres kept current by `DiagramView.placeNode`. Touched layers are the UI shell (`app.ts` toolbar/message/open pipeline), the view (`view.ts` seeding on construction), pure text modules (`headers.ts`, `positions.ts`) and browser I/O (`fileOpen.ts`). Nothing in the repository writes files, downloads, or reads/writes a layout block; those are new.

Mermaid 11.17.2's own preprocessing (`cleanupComments`) defines which `%%` lines it ignores: `%%` not followed by `{` and with at least one more character, after CRLF normalisation and front-matter/directive removal. The existing `stripHeaders` already leaves `%%` comments in the text passed to Mermaid. Restoring positions interacts with the constructor's clear-and-reseed (`view.ts:72-74`) and `placeNode` throwing on unknown ids.

Testing posture is solid for what exists (Vitest pure-function tests, Playwright with FSA stubs injected by `addInitScript`), with clear templates for permission-denied and no-API cases; there is no coverage for writing, download, round-trip or restore, and no fixtures with comments, existing layout blocks or CRLF. Key risks: exact byte round-trip, Mermaid comment-rule edge cases, permission state at save time, and coordinate-frame stability across re-render.

---

## 8. External References

- `/Users/belaboros/_LOCAL_WORK/EPAM-SoftwareFactory/MermaidDiagramEditor/docs/superpowers/tasks/2026-11-28-save-and-restore/story.md` — resolved. AC1 rewrite opened file in place, same name, no other file; AC2 every shape at saved position, including unmoved; AC3 renders in other Mermaid tools without errors; AC4 only layout info differs, earlier block replaced not duplicated; AC5 stored ids placed, new ids auto-laid-out, missing ids ignored, no error; AC6 declined permission: file unchanged, "not saved" message, layout stays on screen unsaved; AC7 no write support: download with opened name, message that original not overwritten. NG1 Save as, NG2 image export, NG3 open/drag, NG4 ontology edits. D1-D4 as in parent D6/D10/D14/D9.
- `docs/superpowers/tasks/2026-11-28-open-and-drag/spec.md` — resolved. "Position map (new shape, the hand-off to `save-and-restore`)": `Point` centre in diagram units, `Positions` keyed by Mermaid node id, `OpenedDiagram {name, text, handle?, positions}`; "seeded from Mermaid's layout on open, updated on drop, and JSON-serialisable". Original text kept unchanged; rendering uses a header-stripped copy.
