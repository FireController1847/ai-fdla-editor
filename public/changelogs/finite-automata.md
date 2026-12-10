# Finite Automata

## v0.14.1

- **Examples:** Center built-in layouts on the logical grid and fit the full graph, including routed labels, on initial display or replacement.

## v0.14.0

- **Examples:** Add EVEN-EVEN over a,b (both counts even, including the null word).

## v0.13.0

- **Examples:** Shared example selection dialog and multiple ready-to-use examples.

## v0.12.3

- **Preview:** Transition table is read-only; edit transitions in graph properties.

## v0.12.2

- **Polish:** Rename the read-only graph settings card to Graph overview.

## v0.12.1

- **Workspace:** Restore New above Save and move black-hole completion into the Check graph dialog, visible only when outgoing transitions are missing.

## v0.12.0

- **Editor:** Infer the alphabet from transition symbols; enter new symbols directly when creating or editing edges. Continue validating every state against the inferred alphabet.

## v0.11.0

- **Workspace:** Export and import versioned FA JSON documents, and automatically restore and save the active draft through the shared IndexedDB workspace API. Added revision conflict handling and local save status.

## v0.10.0

- **Editor:** Added inline selection editing, highlighted incomplete states and invalid edges, and a guided validation dialog with locate actions.
- **Polish:** Smooth sidebar resizing, stable test controls, and grouped context menus.

## v0.9.0

- **Workspace:** Move component properties, alphabet editing, and transition tables into shared on-demand dialogs. Simplify the persistent tools and testing panels.
- **Foundation:** Share graph canvas, routing, model geometry, context actions and workspace rendering with Transition Graph without relaxing deterministic FA rules.

## v0.8.0

- **Canvas:** Added context-sensitive right-click menus for states, connections, and the background, with deletion, start/final designation, individual transition removal, placement, and view controls.

## v0.7.2

- **Fix:** Consume ordinary wheel events across the entire graph and zoom over states and transitions as well as the background, preventing accidental page scrolling.

## v0.7.1

- **Fix:** Defer canvas Teleport target resolution until the dialog is mounted, preventing a null-parent error when maximizing the graph.

## v0.7.0

- **Canvas:** Use a hand cursor on the idle background and the move cursor only while pressing it. Scroll over the background to zoom in 25% steps around the pointer.

## v0.6.0

- **Canvas:** Added an animated maximized graph view with a dimmed backdrop, keyboard-accessible restore controls, and preserved camera and zoom state.

## v0.5.0

- **Canvas:** Center the automaton initially and on new/load, with a Center graph control and direct background drag panning at any zoom. State placement and snapping retain logical coordinates.

## v0.4.0

- **Workspace:** Added independent collapsible tool and properties sidebars. The graph expands into freed space without changing its zoom or editor state.

## v0.3.0

- **Canvas:** Added independent 25–300% graph zoom with a slider, increment buttons, and a 100% reset. Grid dots, states, arrows, and text scale together while sidebars and tables remain unchanged.

## v0.2.0

- **Editor:** Added a three-pane visual workspace with a dotted snap grid, draggable states, transition tools, and automatic arrow routing.
- **Validation:** Enforced one start state and deterministic single-symbol transitions; added explicit incomplete-machine diagnostics and black-hole completion.
- **Analysis:** Added editable transition tables and stepwise input tracing.

## v0.1.0

- **Foundation:** Added an independently versioned application workspace and navigation tab.
