# Testing Patterns

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: Vitest vs Playwright placement, the `__mde` test hook, fixtures and browser stubs; test and type-check commands live in `.ai-run/guides/quality-gates.md`.

## Overview

Vitest with jsdom runs `tests/**/*.test.ts` against DOM-free modules and the Mermaid parser; Playwright (Chromium) runs `e2e/*.spec.ts` against a fresh production build served by `vite preview`, driving the app through `window.__mde`.

| Part | What it holds | Start here |
|---|---|---|
| `tests/` | unit tests per module | `tests/layout.test.ts` |
| `tests/fixtures/` | one Mermaid construct per .mmd file | `tests/fixtures/basic.mmd` |
| `e2e/` | browser specs: spike, view, smoke, save, restore | `e2e/save.spec.ts::installFsStub` |

## Organization and naming

### Rules
- R1. Put a unit test for `src/<module>.ts` in `tests/<module>.test.ts`; put a test that needs SVG layout (`getBBox`, `getCTM`) in `e2e/<feature>.spec.ts`. Evidence: `vite.config.ts::test`, `playwright.config.ts::testDir`

## Test shape

### Rules
- R1. In an e2e spec, wait for `window.__mde?.app !== undefined` after `page.goto('/')`, then drive the app through `window.__mde.app` (`open({ name, text })`, `save()`, `current()`, `view()`) unless the file chooser itself is under test. Evidence: `src/main.ts::hook`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| driving node drags in an e2e spec | `e2e/save.spec.ts::drag` | screen-space drag from the node's bounding box via `__mde.app.view()` | exemplar is a test |

## Fixtures and factories

### Rules
- R1. Add a Mermaid input as `tests/fixtures/<construct>.mmd`, one construct per file, and read it from Vitest with `readFileSync` and from Playwright with `new URL('../tests/fixtures/<name>', import.meta.url)`. Evidence: `tests/mermaidAdapter.test.ts::fx`, `e2e/smoke.spec.ts::fixtureText`

## Mocking

### Rules
- R1. Stub browser APIs in e2e with `page.addInitScript` before `page.goto`: delete `showOpenFilePicker` for the no-File-System-Access path, or install a fake handle as `installFsStub` does. Evidence: `e2e/save.spec.ts::installFsStub`
- R2. Simulate a render failure in e2e by setting `window.__mdeTest.wrapRenderView` in an init script; `src/main.ts` wraps the real `renderView` with it before `createApp`. Evidence: `src/main.ts::TestSeam`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| faking a `FileSystemFileHandle` in a unit test | `tests/fileSave.test.ts::fakeHandle` | `vi.fn` permission, `getFile` and writable with failure switches | exemplar is a test |

## Test environment

### Rules
- R1. Type-check test code yourself before relying on it: `tsconfig.json` includes `src` alone, so `npm run build` does not type-check `tests/` or `e2e/`, and Vitest and Playwright transpile without type-checking. Evidence: `tsconfig.json::include`

## Examples

### Fake File System Access handle

Source: `tests/fileSave.test.ts::fakeHandle`

```ts
function fakeHandle(o: Opts = {}) {
  const writable = {
    write: vi.fn(async () => {
      if (o.writeRejects) throw new Error('disk full');
    }),
    close: vi.fn(async () => {}),
    abort: vi.fn(async () => {}),
  };
  const handle = {
    queryPermission: vi.fn(async () => o.query ?? 'granted'),
    requestPermission: vi.fn(async () => o.request ?? 'granted'),
    getFile: vi.fn(async () => {
      if (o.getFileRejects) throw new Error('gone');
      return { arrayBuffer: async () => enc(o.disk ?? '') };
    }),
    createWritable: vi.fn(async () => writable),
  };
  return { handle: handle as unknown as FileSystemFileHandle, h: handle, writable };
}
```

## Common pitfalls

| Symptom | Cause | Fix | Evidence |
|---|---|---|---|
| A type error in a test is not reported by `npm run build` | tsconfig.json includes src only | type-check test files separately | `tsconfig.json::include` |
| `npm test` passes with no tests found | `passWithNoTests: true` | check the reported test count | `vite.config.ts::passWithNoTests` |

## Quick reference

| Task | Do | Where |
|---|---|---|
| Add a parser fixture | add tests/fixtures/<construct>.mmd and a case in mermaidAdapter.test.ts | `tests/mermaidAdapter.test.ts::model` |
| Test a save outcome | use installFsStub and openStub, then app.save() | `e2e/save.spec.ts::openStub` |
| Test a render failure | set __mdeTest.wrapRenderView in addInitScript | `src/main.ts::TestSeam` |
