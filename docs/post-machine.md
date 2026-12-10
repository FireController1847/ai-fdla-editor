# Post Machine

The November 10 CS 4410 notes describe a deterministic machine whose STORE
(queue) initially contains the input. READ removes the leftmost character
and branches on it; ADD appends a character at the right. Only READ branches.
START has no incoming edges, ACCEPT and REJECT have no outgoing edges, and
a missing READ exit implies rejection. Acceptance occurs at ACCEPT,
regardless of remaining store content.

Place instruction nodes on the shared snap-grid canvas: READ is a diamond,
ADD a rectangle, START and halt states ovals. Select an ADD node to edit
its character. Connect START/ADD by unconditional edges and READ by one
character or Δ (empty store). Duplicate READ exits for one character and
multiple START/ADD exits are forbidden. Δ is reserved for blank; reading
an empty store leaves it empty. The input and store alphabets are inferred
from READ branches and ADD characters. Because a READ branch may match an
auxiliary store symbol, the Graph overview allows marking inferred input
symbols as store-only. This is an optional restriction, not a required
alphabet declaration. Input starts in the store, not on a separate tape.

The test panel highlights the active instruction and displays the store as
a continuous tape strip, front at left. Step through execution or open
the read-only transition/trace tables. A repeated complete configuration
proves a deterministic loop. A step or store limit only indicates an
undetermined result (12,000 steps, 512 store symbols, 128 input symbols).
The initial example recognizes even-length unary words; the graph can
also append auxiliary characters for more complex computations.
Drafts autosave through IndexedDB. JSON Save/Load includes store-only exclusions.
READ and ADD are numbered within their own operation type in state ID order.

The aⁿbⁿaⁿ example (n ≥ 0) uses a queue delimiter M and trailing-block
marker C. An initial rotation classifies the input into a, b and C blocks;
subsequent rotations remove one symbol from each block. It accepts when
the delimiter is reached at the start of a round. Missing expected symbols
reject. M and C are store-only, excluded from input.
