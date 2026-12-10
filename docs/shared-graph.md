# Shared graph infrastructure

- src/components/graph/model.ts: graph data, geometry, alphabet and
  state operations, graph rules contract.
- src/components/graph/routing.ts: shared edge grouping and Bézier routing.
- src/components/graph/graph-canvas.ts: SVG rendering, camera, input,
  context menus and modal maximization.
- src/components/graph/graph-workspace.ts: graph editor composition,
  tools, dialogs and word testing, with injected graph-specific rules.
- src/components/graph/graph.css: shared visual styling.

FA supplies deterministic connection, validation, tracing and completion
operations. TG supplies nondeterministic connection, validation and
configuration-search tracing. Both use PopupDialog for editing and
useDialog for native modal lifecycle. Each canvas has unique SVG and
dialog identifiers, allowing both applications to remain mounted at once.
Graphs remain independent workspaces, with shared draft persistence and no database schema migration.

Quick selection editing and full properties dialogs share transactional label
replacement. The shared `graphDiagnostics` function drives FA/TG validation,
word-test eligibility, component warning outlines and the Check graph dialog.
FA reports missing/duplicate outgoing symbols; TG permits absent transitions,
null labels, and nondeterminism. Locate selects and centers a problematic
component without modifying graph coordinates. Sidebar collapse animates only
layout and appearance, never state coordinates or edge geometry.

Graph file encoding and decoding live in graph-document.ts; graph-draft.ts
owns revision-checked IndexedDB hydration and autosave. Both are shared by
FA and TG. See [Graph JSON and local drafts](graph-document.md).

Graph alphabets are derived from transition labels by inferAlphabet and
updated through replaceTransitions; the JSON v1 alphabet field is retained
as a derived snapshot, not a separate editable declaration.

PDA uses the shared GraphCanvas with instruction-specific labels, subtitles,
branch rendering, and context menu options. Its model and configuration
simulation are separate from FA/TG rules and graph document persistence.

Built-in graph examples are translated as a whole onto the logical grid
center, preserving relative positions and spacing. Initial display and graph
replacement fit and center the bounding geometry, including node outlines,
start arrows, curve control points and label boxes. Center graph restores
this fit. Manual panning, zooming, and diagnostic focus disable resize
refitting until a graph is replaced or explicitly centered. Fit respects
the existing 25–100% automatic zoom range; unusually narrow viewports or
very long labels may require manual navigation. Imported positions are not
rewritten.
