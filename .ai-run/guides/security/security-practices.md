# Security Practices

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: output safety for file-derived text and input refusal before render; the File System Access permission lives in `.ai-run/guides/integration/external-integrations.md`, the Mermaid pin in `.ai-run/guides/development/development-practices.md`.

## Overview

Client-side only: the risks are file text reaching the DOM as markup and Mermaid rendering untrusted diagrams. Messages use textContent and Mermaid runs with securityLevel strict.

| Part | What it holds | Start here |
|---|---|---|
| `src/app.ts` | message output | `src/app.ts::say` |
| `src/mermaidAdapter.ts` | Mermaid config and SVG insertion | `src/mermaidAdapter.ts::renderView` |

## Input validation

### Rules
- R1. Check the extension with `extensionRefusal` before reading any diagram text, and render a parsed model only after `validate` returns null. Evidence: `src/validate.ts::extensionRefusal`, `src/app.ts::open`

## Injection and output safety

### Rules
- R1. Put file-derived text (messages, file names, labels) into the page with `textContent` through `say`, never `innerHTML` (AR-3); the one `innerHTML` in `src/` loads Mermaid's own SVG output inside `renderView`. Evidence: `src/app.ts::say`
- R2. Keep `securityLevel: 'strict'` in each `mermaid.initialize` call (`src/main.ts` and `ensureInitialized`); `renderView` inserts Mermaid's SVG as markup. Evidence: `src/mermaidAdapter.ts::ensureInitialized`

## Common pitfalls

| Symptom | Cause | Fix | Evidence |
|---|---|---|---|
| Markup in a diagram appears as HTML in the message | message set with innerHTML | use say (textContent) | `src/app.ts::say` |
