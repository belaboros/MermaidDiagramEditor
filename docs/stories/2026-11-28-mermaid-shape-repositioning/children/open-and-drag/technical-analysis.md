# Technical Research

**Task**: mermaid diagram editor file-open drag-reposition shapes layout save-as
**Generated**: 2026-11-28
**Research path**: filesystem (sliced from the parent analysis for child `open-and-drag`)

---

## 1. Original Context

"I need a mermaid diagram editor application. The application opens a mermaid diagram file. The user moves the shapes to different places and saves the diagram with a different name." (Greenfield: the project folder /Users/belaboros/_LOCAL_WORK/EPAM-SoftwareFactory/MermaidDiagramEditor is empty apart from this story folder.)

---

## 2. Codebase Findings

Searched scope: `/Users/belaboros/_LOCAL_WORK/EPAM-SoftwareFactory/MermaidDiagramEditor` (recursive listing). Contents: only `docs/stories/2026-11-28-mermaid-shape-repositioning/state.local.json` (SDLC Factory workflow state: flow `product-owner`, stage 3). No source code, manifest, git repository, tests or config exist.

### Existing Implementations
- **Purpose: "I can open a mermaid diagram file in the app."** None found. Searched for any file in the project; no source, no manifest.
- **Purpose: "I can move the shapes of the diagram to different places."** None found (same search).
- **Purpose: "I can save the diagram with my changed layout under a different name."** None found (same search).
- Other touched code: none.

### Decisions Already in the Code
- None found. There is no language, framework, UI technology, packaging (web / desktop / CLI) or storage format chosen. Each of these is open for the spec.
- Local toolchain available on the machine (not a project decision): `node` v26.13.1, `npm` (`/opt/homebrew/bin`), `python3`. No locally installed `mermaid` package found in a shallow search of `node_modules` directories.

### Task Statements Checked Against the Code
- "the project folder ... is empty apart from this story folder" — **holds** (listing shows only `docs/stories/.../state.local.json`).
- "The application opens a mermaid diagram file" — **unverified**: what a "mermaid diagram file" is (`.mmd`/`.mermaid` text, Markdown with fenced ` ```mermaid ` blocks, which diagram types) is not stated; no sample file is in reach. A sample file from the requester would settle it.
- "The user moves the shapes to different places and saves the diagram" — **unverified**: standard Mermaid text syntax describes structure and lets the renderer compute layout; nothing in reach (no library, no spec copy) confirms whether the Mermaid version to be used offers a way to store manual node positions in the file. Reading the Mermaid documentation/changelog for the chosen version would settle it.
- "saves the diagram with a different name" — **unverified** as to output format (Mermaid text, text plus position metadata, image/SVG, sidecar file). Not stated by the task.

### Consumers of Changed Contracts
- None found. No existing code, so no shared contract has consumers. Searched the whole project tree.

### Architecture and Layers Affected
- No existing layers. Greenfield: every layer (file I/O, parsing/rendering, interactive canvas, persistence/serialization, app shell) would be new.

### Integration Points
- None existing. External candidate: the Mermaid rendering library (npm `mermaid`), not installed in the project.

### Patterns and Conventions
- None found in code.

---

## 3. Documentation Findings

### Guides and Architecture Docs
No guides found — `.ai-run/guides/` and `docs/` design docs absent (only the story folder exists).

### Architectural Decisions
None recorded (no ADRs, no inline comments, no CHANGELOG).

### Derived Conventions
None derivable — no code to derive from.

---

## 4. Testing Landscape

### Existing Coverage
None. No test directories or files.

### Testing Framework and Patterns
None chosen.

### Coverage Gaps
Everything: file open, shape dragging, layout persistence, save-as all have zero coverage because nothing exists.

---

## 5. Configuration and Environment

### Environment Variables
None found.

### Configuration Files
None found (no manifest, no build config).

### Feature Flags and Deployment Concerns
None found. Not a git repository yet (`git` not initialized in the project folder).

---

## 6. Risk Indicators

- Greenfield with no technology decisions: language and build tooling are unchosen (the platform is decided: web browser); this slice creates the project scaffold and test setup.
- Speculative: Mermaid renders to static SVG; making rendered shapes draggable and keeping edges attached while dragging is not a built-in Mermaid feature and would be custom work on the SVG or a separate canvas model.
- Speculative: the starting layout should come from Mermaid's own flowchart layout (parent D8); whether Mermaid exposes computed node positions well enough to drive a draggable canvas is unconfirmed — a short spike settles it.
- Supported input narrowed by the user: flowchart/graph only, no subgraphs, styles or non-rectangular shapes; such files are refused.
- No test framework, no CI, no git repository: setup is part of this slice.
- No sample input file available to validate parsing assumptions.

---

## 7. Summary for Complexity Assessment

Slice 1 of 2 (open-and-drag) of a fully greenfield browser app. It sets up the project and test tooling, opens a local .mmd flowchart, renders it with Mermaid's automatic layout, rejects unsupported files, and makes shapes draggable with relation lines following, on a pannable/zoomable canvas. Positions live only in memory; nothing is saved. Main risks: extracting Mermaid's layout positions and building drag with attached edges on top of Mermaid's static output.

---

## 8. External References

None named by the task.
