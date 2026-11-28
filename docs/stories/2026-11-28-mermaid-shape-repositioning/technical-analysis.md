# Technical Research

**Task**: mermaid diagram editor file-open drag-reposition shapes layout save-as
**Generated**: 2026-11-28
**Research path**: filesystem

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

- Greenfield with no technology decisions: platform (browser app, desktop wrapper such as Electron/Tauri, or other), language and build tooling are all unchosen; the spec must fix them.
- Speculative: Mermaid is a text-to-diagram format whose layout is computed by the renderer (dagre/ELK). Persisting user-moved positions may not be expressible in plain Mermaid syntax for most diagram types, so "save with moved shapes" may require a format extension (comments, front-matter/config, sidecar file) or a non-Mermaid export. This is the central technical uncertainty.
- Speculative: Mermaid renders to static SVG; making rendered shapes draggable and keeping edges attached while dragging is not a built-in Mermaid feature and would be custom work on the SVG or a separate canvas model.
- Scope of "mermaid diagram file" undefined: which diagram types (flowchart only vs. sequence, class, state, ER...) are supported changes the size significantly; "shapes" suggests flowchart-like diagrams.
- Save-as semantics undefined: browser apps cannot write arbitrary files without the File System Access API (browser-dependent) or a download; desktop apps can. Depends on platform choice.
- No test framework, no CI, no git repository: setup is part of the work.
- No sample input file available to validate parsing assumptions.

---

## 7. Summary for Complexity Assessment

The project folder is empty apart from SDLC workflow state, so this is a fully greenfield build. Every layer is new: an app shell, file opening, Mermaid parsing/rendering, an interactive layer letting the user drag shapes, and a save-as path that writes the result under a new name. No existing code, conventions, guides, tests or config constrain or help the work; Node v26 and npm are available locally, but no Mermaid package is installed.

Technical novelty sits in one place: Mermaid computes layout automatically, and standard Mermaid text has no confirmed way to store manually placed node positions. Making rendered shapes draggable (with connected edges following) and keeping those positions across save and reopen is not something the Mermaid library provides out of the box, so the persistence format and drag mechanics are the main design questions. Those questions, plus the unchosen platform (browser vs. desktop) and the undefined set of supported diagram types, drive most of the size uncertainty.

Test posture: no tests and no framework, so test infrastructure has to be set up from scratch. Key risk factors are the position-persistence format, the drag/edge-rerouting implementation, the platform-dependent file save-as behaviour, and the lack of a sample input file.

---

## 8. External References

None named by the task.
