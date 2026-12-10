# Finite Automata workspace

The CS 4410 September 1 and 3 lectures define a finite automaton using a finite
set of states with exactly one starting state and zero or more final states,
an input alphabet, and exactly one transition per state and input symbol.
The graph and transition table are two views of the same model.

The editor permits incomplete drafts but refuses membership testing until
every state has a destination for every symbol. A start is automatically
assigned to the first state and reassigned if the current start is deleted
and other states remain. Setting another start transfers the designation.
An explicit completion command creates a nonaccepting black-hole state,
fills missing destinations and adds loops for all alphabet symbols.
Transition creation cannot add a second outgoing destination for a symbol;
the property inspector/table explicitly replaces a destination.

Use the left tools to place a state/final state or select a transition
symbol and click its source and destination (twice on one state for a loop).
Select mode supports dragging and keyboard movement. The right inspector
edits the selected item and global alphabet and traces a complete word.
The graph header provides independent Show/Hide tools and properties buttons.
Collapsing a sidebar frees its space without resetting graph zoom, selection,
or test state; both can be restored at any time.
The class's minus and plus markers are shown alongside conventional start
arrows and final rings.

The scrollable SVG canvas uses a fixed logical size of 1440 × 960 with
24-unit snapping. Its independent zoom toolbar provides 25–300% scaling
in 25% increments, with a slider, increment buttons, and a 100% reset.
The entire SVG, including text, dots, arrows and hit targets, scales uniformly;
sidebars and the transition table do not scale. Zoom retains the viewport
center where scroll bounds allow, and inverse SVG coordinate mapping keeps
placement and dragging aligned with the original grid. States
stay separated by at least 96 pixels. Routing groups symbols with the same
ordered endpoints, bends reciprocal arrows apart, chooses self-loop
directions and scores alternative Bézier paths against nearby states and
canvas bounds. It is a heuristic, not a guarantee of zero crossings.
The workspace uses practical limits of 64 states and 16 alphabet letters
or digits, as well as 512-character test inputs. These are UI limits, not
theoretical restrictions. The alphabet rejects null transitions; Λ or ʌ
alone in the test input denotes the empty word.

State remains in memory across tab switches. Persistence, dedicated panning, graph
export, undo/redo and model conversion are outside this first release.
