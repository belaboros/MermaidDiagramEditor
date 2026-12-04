# Layout File Format

**Project**: mermaid-diagram-editor · **Stack**: TypeScript, vanilla DOM + mermaid 11.17.2 · **Scope**: the stored layout block grammar and the file encoding round-trip; the open and save pipelines that call them live in `.ai-run/guides/architecture/architecture.md`.

## Overview

Node positions are stored in the .mmd file as a trailing `%% mde-layout begin v1` ... `%% mde-layout end` comment block with one `%% <id> <x> <y>` line per node; Mermaid ignores the block. Files are decoded as strict UTF-8 with the BOM noted.

| Part | What it holds | Start here |
|---|---|---|
| `src/layout.ts` | block grammar, writer, reader | `src/layout.ts::scanBlock` |
| `src/decode.ts` | UTF-8 and BOM decoding | `src/decode.ts::decodeFile` |
| `src/headers.ts` | front-matter and directive stripping | `src/headers.ts::stripHeaders` |

## Layout block

### Rules
- R1. Read and write the layout block through `readLayout` and `withLayout`, which share `scanBlock`, so writer and reader keep one grammar. Evidence: `src/layout.ts::scanBlock`
- R2. Treat a block as the editor's only when it is well formed and ends the text; `scanBlock` returns null otherwise and `withLayout` keeps those bytes (AC9). Evidence: `src/layout.ts::scanBlock`
- R3. Write coordinates through `fmt` (one decimal, non-finite as `0`, no negative zero) and the file's own line ending from its first line break. Evidence: `src/layout.ts::fmt`, `src/layout.ts::withLayout`
- R4. Give `parseModel` and `renderView` the `stripHeaders` output, but keep the unstripped `file.text` in `OpenedDiagram.text`, so Save writes front-matter and `%%{ }%%` directives back unchanged. Evidence: `src/app.ts::open`, `src/headers.ts::stripHeaders`

### Read first
| When you are | Exemplar | Why this one | Tests |
|---|---|---|---|
| changing the stored layout format | `src/layout.ts::scanBlock` | backward scan from the end that both reader and writer use | `tests/layout.test.ts` |

## Encoding

### Rules
- R1. Decode opened bytes with `decodeFile` (strict UTF-8; a leading BOM is stripped and noted in `bom`), write the BOM back on Save, and refuse to save when `utf8` is false. Evidence: `src/decode.ts::decodeFile`, `src/app.ts::save`

### Constraints
| Do not | Do instead | Why | Evidence |
|---|---|---|---|
| Read a picked file with `File.text()` | Decode `arrayBuffer()` with `decodeFile` | `File.text()` drops the BOM and replaces invalid bytes silently | `src/fileOpen.ts::openFile` |

## Examples

### Writing the block

Source: `src/layout.ts::withLayout`

```ts
export function withLayout(text: string, positions: Positions): string {
  const block = scanBlock(text);
  const base = block ? text.slice(0, block.start) : text;
  const first = text.indexOf('\n');
  const eol = first > 0 && text[first - 1] === '\r' ? '\r\n' : '\n';
  const lines = [BEGIN];
  for (const [id, p] of Object.entries(positions)) {
    if (id === '' || /[\r\n]/.test(id)) continue;
    lines.push(`%% ${id} ${fmt(p.x)} ${fmt(p.y)}`);
  }
  lines.push(END);
  return base + eol + lines.join(eol) + eol;
}
```

## Common pitfalls

| Symptom | Cause | Fix | Evidence |
|---|---|---|---|
| A second block appears after Save | a block not at the very end of the file is ordinary text | expected: scanBlock reads only the trailing block | `src/layout.ts::scanBlock` |

## Quick reference

| Task | Do | Where |
|---|---|---|
| Change entry syntax | edit ENTRY and fmt together and the AC9 cases | `src/layout.ts::scanBlock` |
| Change header stripping | edit FRONT_MATTER/DIRECTIVE | `src/headers.ts::stripHeaders` |
| Change decoding | edit decodeFile | `src/decode.ts::decodeFile` |
