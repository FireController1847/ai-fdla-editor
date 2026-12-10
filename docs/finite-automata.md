# Finite Automata workspace

The CS 4410 September 1 and 3 lectures define a finite automaton using a finite
set of states with exactly one starting state and zero or more final states,
an input alphabet, and exactly one transition per state and input symbol.
The graph and transition table are two views of the same model.

The editor permits incomplete drafts but refuses membership testing until
every state has a destination for every symbol. A start is automatically
assigned to the first state and reassigned if the current start is deleted
and other states remain. Setting another start transfers the designation.
When transitions are missing, the Check graph dialog offers a completion
command that creates a nonaccepting black-hole state,
fills missing destinations and adds loops for all alphabet symbols.
Transition creation cannot add a second outgoing destination for a symbol;
the property inspector explicitly replaces a destination.

Use the left tools to place a state/final state or enter a transition
symbol and click its source and destination (twice on one state for a loop).
The alphabet is inferred from the symbols on existing transitions, and is
shown read-only. Adding a new symbol requires a destination for it at every
state. Deleting the last occurrence removes that symbol from the alphabet.
An FA with states but no symbols is incomplete in this editor.
Select mode supports dragging and keyboard movement. Component properties
and the read-only transition table are on-demand dialogs using PopupDialog. The right sidebar is limited to the alphabet summary,
validation, and compact word testing. The graph header provides independent
Show/Hide tools and tests buttons.
Collapsing a sidebar frees its space without resetting graph zoom, selection,
or test state; both can be restored at any time.
Right-click a state to edit its properties, set start/final status, or delete
it and its incident transitions. Right-click an arrow to open properties,
remove an individual symbol, or delete the entire connection. Right-click
the background to add a state or final state at the clicked position, center
the graph, or reset zoom. Menus work in the maximized canvas; Properties opens a dialog over the graph. Escape or an outside
click dismisses the menu. Focused states and arrows also support Shift+F10
or the keyboard context-menu key.
The class's minus and plus markers are shown alongside conventional start
arrows and final rings.

The SVG viewport initially centers on the automaton (or the middle of an
empty grid), and recenters on new/load or via the Center graph button.
The background shows a hand pointer when idle and a four-direction move
cursor only during an active background press. Drag to pan at any zoom.
Scroll up or down anywhere on the graph, including states and transitions,
to zoom in or out by 25 percentage points, keeping the point under the cursor
stationary. The canvas consumes ordinary wheel events even at the 25–300%
zoom limits and during dragging, preventing accidental page scrolling.
Browser zoom shortcuts and scrolling outside the canvas remain unchanged.
A short click still performs the selected tool's normal action; dragging
never creates a state. The grid remains a fixed logical 1440 × 960 area;
placement outside that area is ignored. Panning changes the camera only.
The canvas uses
24-unit snapping. Its independent zoom toolbar provides 25–300% scaling
in 25% increments, with a slider, increment buttons, and a 100% reset.
The entire SVG, including text, dots, arrows and hit targets, scales uniformly;
sidebars and the transition table do not scale. The diagonal-arrow button at
the right of the zoom toolbar opens the same canvas in an in-page modal with
a dim backdrop and a 12-pixel margin. The opening animation respects reduced
motion preferences. Restore with the button, Escape, or a backdrop click;
zoom, camera position, tool, selection, and machine remain unchanged. Toolbar zoom retains the viewport
center, and inverse SVG coordinate mapping keeps
placement and dragging aligned with the original grid. States
stay separated by at least 96 pixels. Routing groups symbols with the same
ordered endpoints, bends reciprocal arrows apart, chooses self-loop
directions and scores alternative Bézier paths against nearby states and
canvas bounds. It is a heuristic, not a guarantee of zero crossings.
The workspace uses practical limits of 64 states and 16 alphabet letters
or digits, as well as 512-character test inputs. These are UI limits, not
theoretical restrictions. The alphabet rejects null transitions; Λ or ʌ
alone in the test input denotes the empty word.

State is retained across tab switches and browser reloads via IndexedDB.
Save/Load exchange JSON; undo/redo and model conversion remain future work.

## Quick editing and validation

Select a state to change start/final designation or fill missing outgoing
symbols in the compact details panel. Select an edge or its label to change
or remove individual symbols; conflicting changes leave the original intact.
Red dashed rings and exclamation marks identify incomplete states. The graph
header's Check graph button lists structural issues and Locate centers a
selected component. The button is also available when maximized. Detailed
properties remain available by right-click or double-click. A rejected test
word is not itself a structural defect.

See [graph JSON and local drafts](graph-document.md) for file format and autosave behavior.

The EVEN-EVEN example accepts words over {a,b} with both symbol counts even,
regardless of order, including Λ. The four states track the two parities.
