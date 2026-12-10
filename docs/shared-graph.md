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
Graphs remain independent in-memory workspaces; no persistent writes or
data-schema migration is introduced.
