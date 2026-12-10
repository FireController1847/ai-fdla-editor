# Turing Machine workspace

The November 5 CS 4410 notes distinguish words that are accepted, crash
(moving left from cell zero or having no matching read exit), and loop.
The tuple's mathematical notation is missing from the extracted notes.
This editor adopts the conventional deterministic instruction (source,
read, write, move, destination), with a one-sided tape and moves L/R only.
The initial head is at cell zero and Δ represents blank, including all
unwritten cells to the right. The empty input can be entered as Λ or Δ.

Construct ordinary circular states and oval START, ACCEPT and REJECT states.
Exactly one START is required. The start is an ordinary computational state
that may be revisited; ACCEPT and REJECT halt immediately. Missing transitions
are intentional runtime crashes, not structural completeness errors. Explicit
REJECT is an additional halt option. The input alphabet is inferred from
nonblank READ symbols; the tape alphabet additionally includes written
symbols and Δ. The Graph overview optionally excludes auxiliary symbols from
input. Enter read/write symbols and L/R, then select source and destination.
For example, a→X,R means read a, overwrite it with X, move right, then enter
the destination. Select an existing edge to edit its individual rules.
Only one transition per source/read pair is allowed. No stay-put moves or
nondeterministic transitions are included in this initial editor.

The Test word panel displays a bounded execution trace, highlighting the
active state and tape cell; previous, next, reset and final controls inspect
each configuration. Transition and paged trace tables are read-only.
Acceptance occurs when ACCEPT is reached, regardless of the remaining tape.
A repeated configuration (state, head, canonical tape contents) proves
looping in a deterministic machine. A finite bound does not prove
nontermination: 12,000 transitions, 512 accessible tape cells and 128 input
symbols are implementation limits, reported as undetermined. A move left
from cell zero crashes even if its destination is ACCEPT.

Examples: append a unary symbol, even unary length, binary complement,
mark and return, equal a/b/c blocks, equal a/b/a blocks, repeated configuration, and left
boundary crash. The equal-block example marks each matched a, b and c and
uses M as its left boundary marker, excluding the work symbols from input.
The aⁿbⁿaⁿ example similarly distinguishes the leading and trailing a blocks
with different markers; both examples include the null word (n ≥ 0).

New, Save, Load and Example use the common workspace controls. The local
draft is saved through IndexedDB with revision checks. JSON uses the
fdla-editor.workspace v1 envelope, kind tm, machine and excluded fields.
Each transition symbol is a canonical read/write/move string, e.g. a/X/R.
State geometry, endpoints, IDs, instruction syntax and payload bounds are
validated before replacement; structurally incomplete drafts may be saved.
Tape contents, test input and trace positions are temporary. Existing
FA/TG/CFG/PDA/PM files and database schema are unchanged.
