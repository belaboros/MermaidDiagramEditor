# Open a Mermaid Flowchart and Drag Its Shapes — Story

**Date**: 2026-11-28
**Status**: Approved
**Ticket**: —
**Parent**: ../../story.md

---

## Context

- Greenfield: no application, tests or conventions exist yet. This child creates the app, opens files, renders and enables dragging.
- Mermaid computes a flowchart's layout automatically and has no syntax for node positions.
- Mermaid's own renderer produces a static picture. Draggable shapes, with relation lines that follow a moved shape, must be provided by the editor.
- Positions in this child live only on screen. Saving and restoring them is the sibling child `save-and-restore`.

---

## Complexity

**Size**: L (25/36) · **Recommended flow**: sdlc-standard

Greenfield scaffold plus Mermaid rendering, extraction of layout positions and a custom drag canvas with attached lines and pan/zoom; no precedent and no test setup yet.

---

## Story

**As an** ontology author who keeps ontologies as Mermaid flowcharts, **I want** to open a flowchart file in the browser, see it laid out automatically and drag its shapes to where they make sense **so that** I can arrange a readable ontology diagram.

---

## Background

Mermaid's automatic layout of an ontology with more than a handful of classes is often hard to read, and Mermaid offers no way to fix it by hand. This first slice delivers the editor and the arrangement itself: open, see, drag, pan and zoom. Keeping the arrangement in the file follows in the sibling story.

---

## Acceptance Criteria

- [ ] AC1: Given a Mermaid flowchart file on the user's computer, when the user opens it in the editor, then every node and every relation (labelled or not) in the file is shown with its label, arrow direction and line style, arranged by an automatic layout.
- [ ] AC2: Given an opened diagram, when the user drags a shape to a new place and releases it, then the shape stays where it was dropped, and every relation line attached to it follows and stays connected, both during and after the drag.
- [ ] AC3: Given a diagram larger than the browser window, when the user pans and zooms, then every part of the diagram can be brought into view, and a shape can be dragged to any place in the diagram area.
- [ ] AC4 (negative): Given a file that is not valid Mermaid, is a Mermaid diagram type other than flowchart/graph, or is a flowchart that uses subgraphs, style/class colouring or node shapes other than rectangles, when the user tries to open it, then the editor shows a clear message saying why it cannot be opened and shows no partial diagram.
- [ ] AC5 (negative): Given a diagram is open, when the user opens a different file that cannot be opened (AC4), then the message is shown and the diagram already on screen stays as it was.

---

## Out of Scope

- NG1: Saving positions, rewriting the file, and restoring positions on reopen (sibling child `save-and-restore`).
- NG2: Changing the ontology itself: adding, renaming or deleting nodes or relations.
- NG3: Diagram types other than flowchart/graph; subgraphs, styles/colours and non-rectangular node shapes.
- NG4: Manually re-routing relation lines (bend points).
- NG5: A desktop or installable application.

---

## Decisions

- D1: Which input is supported? → Mermaid flowchart/graph files with plain nodes and relations; files with subgraphs, styles or special shapes are refused — user (parent D3, D13)
- D2: Where does the editor run? → In a web browser; current Chrome and Edge fully supported, other current browsers can open and drag — user (parent D4), PO (parent D9)
- D3: What is the starting layout? → The positions Mermaid's own flowchart layout produces — proposed by PO (parent D8; whether Mermaid exposes them is confirmed in planning)
- D4: How are relation lines drawn after a move? → Attached to both shapes and recomputed automatically; they may cross other shapes — proposed by PO (parent D7, D12)
- D5: How are large diagrams handled? → Pan and zoom, dragging anywhere in the diagram area — proposed by PO: architecture review (parent D11)

---

## Open Questions

- None
