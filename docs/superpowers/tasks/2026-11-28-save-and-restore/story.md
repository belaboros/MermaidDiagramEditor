# Save the Moved Layout into the Mermaid File and Restore It — Story

**Date**: 2026-11-28
**Status**: Approved
**Ticket**: —
**Parent**: ../../story.md

---

## Context

- Builds on the sibling child `open-and-drag`, which opens a flowchart, lays it out automatically and lets the user drag shapes. Positions there live only on screen.
- Mermaid has no syntax for node positions. It treats lines starting with `%%` as comments, except `%%{ ... }%%` lines, which are configuration directives. A file may also begin with a YAML front-matter block.
- Writing back to the opened local file from a browser is available in Chromium-based browsers after the user grants write permission. Other browsers can only download a copy.

---

## Complexity

**Size**: M (18/36) · **Recommended flow**: sdlc-standard

Builds on the open-and-drag canvas: an exact text round-trip with a replaceable layout block, in-place file writing with permission and download fallbacks, and stale-layout tolerance.

---

## Story

**As an** ontology author who arranges Mermaid flowcharts in the editor, **I want** "Save" to write my arrangement back into the file I opened, and to see it again when I reopen that file **so that** I can keep refining one ontology diagram over several sessions, while the file still renders in any other Mermaid tool.

---

## Background

An arrangement that is lost when the browser tab closes is of little use. This slice keeps the positions inside the Mermaid file itself, in a block that other Mermaid tools ignore. One file then carries both the ontology structure and its hand-made layout, and reopening it in the editor shows the layout again.

---

## Acceptance Criteria

- [ ] AC1: Given a diagram with one or more moved shapes, when the user chooses "Save", then the file that was opened is rewritten with the new layout, under the same name and in the same place, and no other file is created.
- [ ] AC2: Given a file saved by the editor, when the user opens it in the editor again, then every shape appears at the position it had when saved, including shapes the user never moved.
- [ ] AC3: Given a file saved by the editor, when it is rendered by any other standard Mermaid tool, then it renders without errors and shows the same nodes and relations as before (laid out automatically by that tool).
- [ ] AC4: Given a file saved by the editor, when its Mermaid content is compared with the file as opened, then the nodes, relations, labels, front-matter, `%%{ }%%` directives and other diagram text are unchanged; the only difference is the stored layout information. A layout block written earlier by the editor is replaced, never duplicated.
- [ ] AC5 (negative): Given a saved file whose stored layout no longer matches the diagram (for example, a node was added or removed by hand in a text editor), when the user opens it, then nodes with a stored position appear there, new nodes are placed by the automatic layout, positions for nodes that no longer exist are ignored, and no error blocks opening.
- [ ] AC6 (negative): Given the browser asks for permission to write to the opened file, when the user declines, then the file is not changed, the editor says it was not saved, and the moved layout stays on screen, still unsaved.
- [ ] AC7 (negative): Given a browser that cannot write to local files, when the user chooses "Save", then the editor downloads the updated file with the opened file's name and tells the user that the original file was not overwritten.

---

## Out of Scope

- NG1: "Save as" (saving to a different name or place) — user (parent D14).
- NG2: Exporting images (SVG/PNG).
- NG3: Opening, rendering and dragging (sibling child `open-and-drag`).
- NG4: Changing the ontology itself.

---

## Decisions

- D1: Where are positions stored? → Inside the Mermaid file, in a `%%` comment block that Mermaid ignores — proposed by PO (parent D6)
- D2: How is the layout written on a second save? → The editor's block is replaced, never duplicated; front-matter and directives are kept unchanged — proposed by PO: architecture review (parent D10)
- D3: Save as or Save? → "Save" only, rewriting the opened file — user (parent D14)
- D4: Which browsers write the file in place? → Current Chrome and Edge; other browsers download a same-name copy — proposed by PO (parent D9)

---

## Open Questions

- None
