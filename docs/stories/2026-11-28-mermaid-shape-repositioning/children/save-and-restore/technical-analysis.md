# Technical Research

**Task**: mermaid diagram editor file-open drag-reposition shapes layout save-as
**Generated**: 2026-11-28
**Research path**: filesystem (sliced from the parent analysis for child `save-and-restore`)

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

- Depends on slice 1 (open-and-drag): its in-memory position model and canvas exist before this slice starts.
- Speculative: persisting user-moved positions is not expressible in plain Mermaid syntax; the decided format is a `%%` comment block (not a `%%{ }%%` directive) that other Mermaid tools ignore. Whether the pinned Mermaid version ignores the block everywhere in the file (including end of file) is unverified — a render test settles it.
- The block becomes a stored format once files exist: it must be replaced, never duplicated, on each save, and all other text (front-matter, directives) must round-trip unchanged.
- Save rewrites the opened file: writing back to a local file in a browser needs the File System Access API (Chromium only, with a user permission prompt); other browsers can only download a copy.
- Stored layouts can drift from the diagram when the file is edited by hand; reopening must tolerate missing and extra entries.

---

## 7. Summary for Complexity Assessment

Slice 2 of 2 (save-and-restore), building on slice 1's open/drag canvas. It writes the current positions into a layout comment block inside the Mermaid file, rewrites the opened file in place ("Save"; no Save as), falls back to a same-name download where the browser cannot write files, handles a declined write permission, and on reopen restores stored positions while tolerating stale entries. Main risks: an exact text round-trip of the Mermaid source and browser-dependent file writing.

---

## 8. External References

None named by the task.
