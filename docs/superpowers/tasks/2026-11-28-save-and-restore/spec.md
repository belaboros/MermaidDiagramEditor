# Save and Restore the Layout — Spec

**Story**: ./story.md · **Builds on**: ../2026-11-28-open-and-drag/spec.md · **Size**: M (18/36)

## Intent

An ontology author arranges a flowchart over several sessions. "Save" stores every shape's position inside the opened `.mmd` file, in a comment block that other Mermaid tools ignore. When the editor opens that file again, it shows the same layout.

## What exists (from technical-analysis.md)

- `OpenedDiagram {name, text, handle?, positions}` (`src/positions.ts:5-7`) holds the original, unstripped text, the optional File System Access handle (read/write was requested at open, and a refusal is tolerated, `src/fileOpen.ts:19-37`) and the live root-space node centres.
- `DiagramView` clears and reseeds `positions` from Mermaid's layout (`src/view.ts:72-74`). `placeNode(id, p)` moves a node and its edges, and throws for an id the diagram does not have (`src/view.ts:112-117`).
- Mermaid 11.17.2 drops a line as a comment only when it starts with `%%`, is not followed by `{` and has at least one more character (`mermaid.core.mjs:968`). Nothing writes files or reads a layout block today.
- The file is read with `File.text()` (`src/fileOpen.ts:36`, `:52`): a UTF-8 decode that drops a leading byte-order mark and turns invalid bytes into U+FFFD.

## Layout block (new shape)

```
%% mde-layout begin v1
%% <node id> <x> <y>
%% mde-layout end
```

- The block goes at the end of the file, with one line per node in the current diagram. `x` and `y` are root-space centres rounded to 1 decimal.
- A node id is everything between `%% ` and the last two numbers, so the parser splits from the right.
- Every line of the block contains `%%` plus more text and never `%%{`, so Mermaid ignores it.
- **Grammar (one scanner, used by both `withLayout` and `readLayout`).** A block is, in order: one line break (CRLF or LF); a line equal to `%% mde-layout begin v1`; zero or more entry lines `%% <id> <x> <y>`, where `<id>` is non-empty and `<x>`, `<y>` each match `-?[0-9]+(\.[0-9]+)?` (so `NaN`, `Infinity` and exponents are not numbers); a line equal to `%% mde-layout end`; then at most one line break and nothing else. Lines are compared after removing the line ending and trailing spaces. The leading line break belongs to the block.
- **Only a block that ends the file is the editor's.** Markers or entry lines that do not form such a block (a begin with no end, an end with no begin, any other line between the markers, a block followed by more text) are ordinary text: `withLayout` keeps every one of their bytes and `readLayout` ignores them.

## Behaviour

1. **Writing.** A pure function `withLayout(text, positions)` removes the editor's block, if the text ends with one, and appends exactly one new block.
   - It uses the file's own line ending (the first line break in the file; LF if it has none).
   - All other bytes stay identical. Saving twice without moves gives identical output.
2. **Reading.** A pure function `readLayout(text)` returns the stored positions of the editor's block (empty when there is none) and never throws.
3. **Restore on open.** After `DiagramView` seeds positions and before commit (`src/app.ts:138-139`), the open pipeline calls `placeNode` for each stored id that is one of the diagram's node ids. Stored ids that do not exist are skipped. Nodes with no stored position keep Mermaid's automatic position.
4. **Reading the file at open.** The file is read as bytes and decoded as UTF-8 with fatal errors. A leading byte-order mark is noted on the opened diagram and put back on Save; the text used for rendering is unchanged from today. A file that is not valid UTF-8 still opens as today, marked as not savable.
5. **Save button.** A Save button in the toolbar (`src/app.ts:50-61`), enabled whenever a diagram is open. The outcome is shown through `say` (plain text). `Saved` is shown only after the write has completed.
   - **The file is not valid UTF-8.** Write and download nothing, and show `"<name>" was not saved: the file is not UTF-8 text.`
   - **The file has a handle.**
     1. Query read/write permission. If it is not granted, request it on this click. If it is still not granted, show `"<name>" was not saved: write permission was declined.` and leave the file and the screen as they are.
     2. Read the current file. If its text differs from the baseline, write nothing, keep the current positions as the pending arrangement for this file, and show `"<name>" changed on disk since it was opened; reopen it to apply your arrangement.` The baseline is the text as opened, or the text written by the last successful Save.
     3. Otherwise, write `withLayout(baseline, positions)` with `createWritable`, set the baseline to what was written, and show `Saved "<name>".`
     4. If reading or writing the file throws at any step (file moved or deleted, disk full, write interrupted), abort the writable, keep the baseline, and show `"<name>" was not saved: the file could not be read or written.`
   - **No handle (no File System Access).** Download `withLayout(opened text, positions)` as `<name>` through a Blob link, and show `Downloaded "<name>"; the original file was not overwritten.` If the download cannot be started, show the could-not-be-written message.
6. **Re-applying a pending arrangement.** When the next file opened is the same file entry as the pending arrangement's handle (`isSameEntry`), after restore (3) `placeNode` is called for each pending id that is one of the diagram's node ids, and `Reapplied your unsaved arrangement to "<name>".` is shown; the arrangement stays unsaved until Save. The pending arrangement is discarded on the next successful open of any file.

## Acceptance criteria

- AC1: With one or more moved shapes, Save in a browser with File System Access rewrites the opened file in place under the same name, and no other file is created. (story AC1)
- AC2: Reopening a saved file shows every shape at its saved position (within 0.1 units), including shapes that were never moved. (story AC2)
- AC3: A saved file renders without errors in Mermaid 11.17.2 with the same nodes and edges as before. (story AC3)
- AC4: With the editor block removed, the saved file is byte-identical to the opened file (also with its editor block removed), including front-matter, `%%{ }%%` directives, other `%%` comments, CRLF line endings, a leading byte-order mark and a missing final line break. Saving again leaves exactly one block. (story AC4)
- AC5: When opening a file whose block names missing ids or lacks some nodes, stored nodes are placed, the others keep the automatic layout, unknown ids are ignored, and no error is shown. (story AC5)
- AC6: If write permission is declined at Save, the file is unchanged, the not-saved message is shown, and the moved layout stays on screen. (story AC6)
- AC7: Without File System Access, Save downloads a file with the opened name, and the message says the original was not overwritten. (story AC7)
- AC8: If the file changed on disk since it was opened or last saved, Save writes nothing and asks the user to reopen it; reopening that file shows the session's positions for every node id still in the diagram, and other nodes follow AC5.
- AC9: A file with markers that do not form a block at its end (unterminated begin, stray end, a non-entry line or `NaN`/`Infinity` between the markers, text after the end marker) keeps every one of those lines after Save, and nothing is restored from them on open.
- AC10: A file that is not valid UTF-8 opens, and Save leaves it unchanged on disk, downloads nothing and shows the not-UTF-8 message.
- AC11: When reading or writing the file fails at Save (file deleted or moved, write rejected), the could-not-be-written message is shown, `Saved` is not, and a following successful Save still compares against the old baseline.

## Non-goals

- "Save as" (story NG1).
- Image export (story NG2).
- Changes to opening, rendering or dragging, beyond the restore step, the strict UTF-8 read with its byte-order-mark note, and re-applying a pending arrangement (story NG3).
- Editing the ontology (story NG4).
- Warning about unsaved moves on opening another file or closing the tab.
- Merging outside edits into the file at Save time.
- Checking AC3 against Mermaid tools other than the pinned 11.17.2.
- Saving files in encodings other than UTF-8.

## Decisions

- The block goes at the end of the file as begin/end marker lines with one `%%` line per shape, over a single JSON line or a block at the top. — user
- When the file changed on disk, Save re-reads it and refuses to write, over overwriting the outside edits or merging into them. — user
- No warning about unsaved moves, over a leave/open prompt. — user
- D1: Positions are stored in a `%%` comment block inside the file. (story D1)
- D2: An earlier editor block is replaced, never duplicated. (story D2)
- D3: Save only, with no Save as. (story D3)
- D4: Chrome and Edge write in place, and other browsers download. (story D4)
- One exact block grammar, shared by writer and reader, over each function deciding block boundaries on its own. — user, answers AR-1
- Only a well-formed block that ends the file is the editor's, and any other marker text is left untouched, over removing every marker block anywhere. — user, answers AR-1
- Save refuses a file that did not decode cleanly as UTF-8, over writing back the lossily decoded text. — user, answers AR-2
- Every read or write failure at Save is reported as not saved, over reusing the permission message or showing nothing. — user, answers AR-3
- A Save refused because the file changed on disk keeps the session's positions and re-applies them by node id when the user reopens that file, over discarding them. — user, answers AR-4
- Save is enabled whenever a diagram is open, over enabling it only after a drag.
- The block uses the file's own line ending, over always LF.
- Coordinates are rounded to 1 decimal, over full precision.
- A block with any line outside the grammar is ordinary text, over ignoring only that line.
- The begin marker carries the version `v1`, over an unversioned marker.
- The line break before the begin marker belongs to the block, over adding it to the file's own text.
- Coordinates are plain decimals only, over any value JavaScript parses as a number.
- A leading byte-order mark is noted at open and written back on Save, over keeping it in the rendered text.
- The not-UTF-8 refusal also covers the download path, over downloading a lossy copy.
- A declined permission offers no download, over a download fallback.
- After a successful Save, the change-on-disk baseline becomes the written text, over always comparing with the text as opened.
- Restore is done with `placeNode` after seeding, over changing how `DiagramView` seeds.
- The pending arrangement holds every on-screen position, over only the shapes dragged this session.
- The pending arrangement is matched to the reopened file by handle (`isSameEntry`), over by file name.
- The pending arrangement is re-applied over the file's stored block, over the stored block winning.
- The pending arrangement is discarded on the next successful open of any file, over keeping it for the whole session.

## Assumptions and risks

- Assumption: Mermaid's re-render of the saved file uses the same root coordinate frame. An e2e test that saves, reopens and compares positions checks this.
- Playwright runs Chromium only. Browsers without File System Access are simulated by deleting the API, and the stubs need `createWritable` (including a failing and a delayed one), `isSameEntry` and download capture.
- A block the user moved off the end of the file, or edited out of the grammar, is no longer read, and the next Save appends a new block beside it.
- Unpinned: positions of shapes the user never dragged are also re-applied from a pending arrangement, so after an outside edit they keep their old automatic place rather than Mermaid's new one.
