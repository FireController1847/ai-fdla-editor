# Regular Expression workspace

The notation follows the August 25–September 1 CS 4410 lecture notes:
individual alphabet symbols and the null word, grouping, binary union,
implicit concatenation, and Kleene closure. Positive closure is written as
superscript ⁺ to distinguish it from binary +. Λ is the canonical null
word; ʌ is accepted as an alternate input spelling. The editor does not
implement programming-regex character classes, anchors, wildcards, or
quantifiers. Empty expression text is invalid, not the null word.

The alphabet is inferred directly from literal Unicode letters/digits,
excluding the reserved null-word symbols; no declaration is required. A
null-only expression has an empty alphabet. The alphabet size, expression length, number of test
words and language preview have practical interface limits; these do not
restrict the mathematical definition of regular languages.

Parsing produces a syntax tree. The membership engine constructs an internal
epsilon-NFA and evaluates complete input words using epsilon closure; it
does not pass the expression to JavaScript RegExp. Enumeration is
length-first and bounded (0–6 symbols, 4096 candidate prefixes, 200
results); a truncated preview is explicitly marked. The syntax tree is
not a transition graph. The alphabet and workspace data are in-memory
only and remain mounted across application tab switches.

The shared three-column workspace places inferred symbol shortcuts and operators, New
and Example on the left, the expression and selectable syntax tree in the
center, and the inferred alphabet overview, word tests and bounded language preview on the
right. Both sidebars collapse. The center header opens the validation and
larger tree dialogs. New clears the expression after confirmation; RE remains
in memory only, with no Save/Load or autosave.
