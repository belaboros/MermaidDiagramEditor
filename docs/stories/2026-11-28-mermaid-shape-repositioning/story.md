# Reposition Ontology Shapes in a Mermaid Flowchart — Story

**Date**: 2026-11-28
**Status**: Approved
**Architecture review**: intent, 2026-11-28, bbb9f1d98728
**Ticket**: —

---

## Context

- Greenfield: the project folder holds no application, tests or conventions yet. Everything (app shell, opening files, rendering, dragging, saving) is new.
- Mermaid computes a diagram's layout automatically and has no syntax for node positions. Any viewer that renders the file lays it out again from scratch.
- Mermaid's own renderer produces a static picture. Draggable shapes, with connecting lines that follow the moved shape, are not built in and must be provided by the editor.
- Mermaid treats lines starting with `%%` as comments, except `%%{ ... }%%` lines, which are configuration directives. A file may also begin with a YAML front-matter block. Positions can therefore be stored in a comment block, and the file stays valid Mermaid that other Mermaid tools render with their own automatic layout.
- Writing back to the file that was opened depends on the browser's file-access support (available in Chromium-based browsers, after the user grants write permission). Other browsers cannot overwrite a local file and can only download a copy.

---

## Complexity

**Size**: XL (27/36) · **Recommended flow**: split into children (see children/)

Greenfield: every layer is new (app shell, Mermaid rendering, drag canvas with pan/zoom, layout-block file format, browser Save to the opened file with fallback), with custom work on top of Mermaid's static output and a round-trip file format. Split into:

- [Open a Mermaid Flowchart and Drag Its Shapes](children/open-and-drag/story.md) — L (25/36) → sdlc-standard
- [Save the Moved Layout into the Mermaid File and Restore It](children/save-and-restore/story.md) — M (18/36) → sdlc-standard (depends on open-and-drag)

---

## Story

**As an** ontology author who keeps ontologies as Mermaid flowcharts, **I want** to open a flowchart file in the browser, see it laid out automatically, drag its shapes to where they make sense and save the result back to the same file **so that** I get a readable ontology diagram whose layout I control and can keep refining in one file.

---

## Background

Ontology diagrams written in Mermaid are laid out by an algorithm. For anything beyond a handful of classes, the result is often hard to read: related classes end up far apart and lines cross. Mermaid gives the author no way to fix this by hand, and nothing remembers a better arrangement. This editor gives authors an automatic starting layout, lets them refine it by dragging, and keeps that arrangement in the saved file. The source file stays plain Mermaid, so it is still usable everywhere else.

---

## Acceptance Criteria

- [ ] AC1: Given a Mermaid flowchart file on the user's computer, when the user opens it in the editor, then every node and every relation (labelled or not) in the file is shown with its label, arrow direction and line style, arranged by an automatic layout.
- [ ] AC2: Given an opened diagram, when the user drags a shape to a new place and releases it, then the shape stays where it was dropped, and every relation line attached to it follows and stays connected, both during and after the drag.
- [ ] AC3: Given a diagram with one or more moved shapes, when the user chooses "Save", then the file that was opened is rewritten with the new layout, under the same name and in the same place, and no other file is created.
- [ ] AC4: Given a diagram larger than the browser window, when the user pans and zooms, then every part of the diagram can be brought into view, and a shape can be dragged to any place in the diagram area.
- [ ] AC5: Given a file saved by the editor, when the user opens it in the editor again, then every shape appears at the position it had when saved, and shapes the user never moved keep the positions they had when saved.
- [ ] AC6: Given a file saved by the editor, when it is rendered by any other standard Mermaid tool, then it renders without errors and shows the same nodes and relations as the original (laid out automatically by that tool).
- [ ] AC7: Given a file saved by the editor, when its Mermaid content is compared with the opened file, then the nodes, relations, labels, front-matter, `%%{ }%%` directives and other diagram text are unchanged; the only difference is the stored layout information. A layout block written earlier by the editor is replaced, never duplicated.
- [ ] AC8 (negative): Given a file that is not valid Mermaid, is a Mermaid diagram type other than flowchart/graph, or is a flowchart that uses subgraphs, style/class colouring or node shapes other than rectangles, when the user tries to open it, then the editor shows a clear message saying why it cannot be opened and shows no partial diagram.
- [ ] AC9 (negative): Given a saved file whose stored layout no longer matches the diagram (for example, a node was added or removed by hand in a text editor), when the user opens it, then nodes with a stored position appear there, new nodes are placed by the automatic layout, positions for nodes that no longer exist are ignored, and no error blocks opening.
- [ ] AC10 (negative): Given the browser asks for permission to write to the opened file, when the user declines, then the file is not changed, the editor says it was not saved, and the moved layout stays on screen, still unsaved.
- [ ] AC11 (negative): Given a browser that cannot write to local files, when the user chooses "Save", then the editor downloads the updated file with the opened file's name and tells the user that the original file was not overwritten.

---

## Out of Scope

- NG1: Changing the ontology itself: adding, renaming or deleting nodes or relations, on the canvas or in the text.
- NG2: Diagram types other than flowchart/graph (classDiagram, sequence, ER, etc.).
- NG3: Reading ontology formats such as OWL, Turtle or RDF.
- NG4: Exporting images (SVG/PNG).
- NG5: "Save as" (saving to a different name or place). Only "Save", which rewrites the opened file.
- NG6: A desktop or installable application; the editor runs in a web browser.
- NG7: Manually re-routing relation lines (bend points). Lines follow their shapes automatically.
- NG8: Drawing subgraphs (grouping boxes), styles/colours and non-rectangular node shapes; such files are refused (AC8).

---

## Decisions

- D1: Is Mermaid a suitable format for ontologies with hand-placed layout? → Yes, as the structure file, with positions stored alongside — user (accepted the PO recommendation)
- D2: Where do the ontologies come from? → Existing Mermaid (.mmd) files — user
- D3: Which Mermaid diagram type is supported first? → flowchart / graph only — user
- D4: Where does the editor run? → In a web browser — user
- D5: Can the user change the ontology in this version? → No, only move shapes — user
- D6: Where are positions stored? → Inside the saved Mermaid file, in a comment block that Mermaid ignores, so one file carries both structure and layout and stays renderable elsewhere — proposed by PO: follows D1/D2 and lets Save rewrite a single file (technical analysis §6)
- D7: How are relation lines drawn after a move? → They stay attached to both shapes and are recomputed automatically; no manual bend points — proposed by PO: keeps the first version to moving shapes only (D5)
- D8: What is the initial layout of a file with no stored positions? → The positions Mermaid's own flowchart layout produces, so the starting picture matches what authors see in other Mermaid tools — proposed by PO: matches what authors already see; architecture review asked to make this explicit (whether Mermaid exposes these positions is to be confirmed in planning)
- D9: Which browsers are supported? → Current Chrome and Edge fully; other current browsers can open and edit, and save through a download (AC11) — proposed by PO: writing to a local file is Chromium-only (technical analysis §6)
- D10: How is the stored layout written on a second save? → The editor's layout block is replaced, never duplicated; front-matter and `%%{ }%%` directives in the opened file are kept unchanged (AC7) — proposed by PO: architecture review
- D11: How are diagrams larger than the window handled? → The canvas can be panned and zoomed, and shapes can be dragged anywhere in it (AC4) — proposed by PO: architecture review
- D12: May a recomputed relation line cross other shapes? → Yes in this version; lines are drawn shape to shape with no obstacle avoidance, since the author fixes crossings by moving shapes — proposed by PO: architecture review, follows D7
- D13: Do the ontology flowcharts use subgraphs, styles/colours or non-rectangular node shapes? → No; files that use them are refused with a clear message (AC8) — user
- D14: Save as or Save? → "Save" only, which rewrites the opened file; "Save as" is removed from scope (NG5) — user

---

## Open Questions

- None
