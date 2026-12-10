# Pushdown Automata

The editor uses the operation-state notation in the October 15 and October
29 CS 4410 notes: a one-way input tape, initially empty stack, one START
with no incoming edges, ACCEPT/REJECT halts with no outgoing edges,
nonbranching PUSH and branching READ/POP. Place instructions using the
shared dotted-grid canvas, then connect them. START/PUSH exits have no
label; READ/POP exits match one character or Δ. A PUSH adds its selected
character to the top. READ consumes one tape character; POP consumes the
top stack character. Δ denotes end of input or empty stack, and does not
advance the tape or remove a character. Missing exits terminate that
branch without acceptance. ACCEPT requires all input consumed, but not
an empty stack (explicit POP tests can enforce that condition).

PDA permits multiple matching READ/POP/START exits; DPDA permits at most
one exit per observed symbol and at most one unconditional START exit.
PUSH requires exactly one exit. Two-stack PDA permits choosing stack 1
or 2 on PUSH and POP. The supplied two-stack lecture contains only a
heading, so the blank convention, full-input acceptance, and independent
stack selection are documented implementation choices. The examples use
one stack to recognize equal blocks of a and b including the empty word.

Simulation explores configurations (instruction, tape offset, both stacks)
with breadth-first search. It shows one accepting trace, or a representative
dead-end trace if none exists. Duplicate configurations are not revisited.
A search cap (12,000 configurations, 100,000 edge expansions, 128 characters
per stack, 128 input symbols) yields undetermined rather than rejection.
The trace table shows the remaining tape and stack contents top-first.
The transition and trace tables are read-only previews; the graph and
properties support editing.
Variant drafts are independently editable and saved together via IndexedDB.
Save exports all three variants; Load restores them and the active variant.
New and Example replace only the active variant. Operation identifiers are
numbered within each instruction type in state ID order (READ₁, READ₂, etc.).

Instruction nodes follow operation-specific shapes: rectangular PUSH,
diamond READ/POP, and oval START/ACCEPT/REJECT. Halts and START have no
secondary name on the canvas. Input and stack traces are continuous strips
with shared cell borders. Δ is reserved for blanks, not an alphabet symbol.

For PDA and 2PDA, the Test word execution mode can switch between Automatic
search and Manual choices. Manual Next executes a uniquely matching exit;
when multiple exits match the current READ, POP or START, the user selects
one. Previous restores the prior configuration and discards the abandoned
suffix, allowing another choice. Reset starts again. The tape/stack tracker
and trace table reflect the selected path, not a precomputed accepting trace.
A rejected path is not evidence that the input is outside the language; use
Automatic search for membership. Manual paths are limited to 12,000
configurations and 128 characters per stack. Changing the machine, input or
execution mode resets the trace. DPDA has no branch chooser.

The aⁿbⁿ example (n ≥ 0) is available in all variants. The aⁿbⁿaⁿ example
is available only in 2PDA: it counts leading a on stack 1, transfers a marker
to stack 2 for each b, verifies stack 1 is empty, and pops stack 2 for trailing
a. The language is not context-free, so no single-stack PDA can recognize it.
