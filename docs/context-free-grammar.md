# Context-Free Grammar workspace

The vertical editor follows the course's CFG definition (October 1): an alphabet
of terminals, a set of nonterminals including start symbol S, and productions
with exactly one nonterminal on the left and a finite string of terminals and/or
nonterminals (possibly empty) on the right.

Enter each production as a row, for example S → A, a and A → a.
Commas or vertical bars separate alternatives, not symbols in a concatenation.
Whitespace is ignored inside production alternatives. Use Λ for the null word
(λ, ʌ and ε are also recognized). An empty editing field is an incomplete
production, not an implicit null production. Duplicate alternatives are
deduplicated in the parsed grammar. Nonterminals and terminals are inferred
from production rows; S is the fixed start, uppercase letters are nonterminals,
and other letters or digits are terminals. A referenced nonterminal without
productions is permitted; it may be unproductive.
For example, S → S, a has alternatives S and a and generates only a. To
recognize one or more a symbols, use S → Sa, a or S → aS, a. S → SS, a
also generates one or more a symbols, with ambiguous derivations.

Structural validation identifies invalid production rows and symbol limits.
The Check grammar dialog locates errors. Nullable, unproductive and unreachable
sets are computed by fixed-point algorithms; a valid grammar can generate the
empty language. These analysis results are not structural errors.

Membership uses Earley chart recognition with one parse witness per item;
unit cycles, null productions, left recursion and ambiguity do not require
normal-form conversion. Accepted inputs show the selected leftmost derivation (October 27
notes), highlighting the production row used at each step. A bounded leftmost search finds up to 12 distinct derivation witnesses for the tested word, selectable in the test panel and Tree preview. It reports whether the search exhausted its possibilities; a single witness does not establish unambiguity when limits are reached. Recognition is independent of enumeration. Word length is limited to
64 symbols, chart size to 40,000 items and work to 600,000 insertion attempts.
A resource limit reports unknown, not rejected. Derivation display is limited
to 300 production steps and 1,024 frontier symbols, independently of recognition.
Additional UI limits: 64 rows, 128 distinct alternatives, 64 symbols per RHS,
32 terminals and 32 nonterminals. All are implementation limits, not CFG restrictions.

Uses the existing PopupDialog for confirmation and validation. Grammar state
is independent of FA/TG and saved locally through IndexedDB; JSON Save/Load
preserves raw production rows including unfinished ones; normal-form transformations, grammar conversion
are not included in this first release.

The workspace follows the shared three-column layout: workspace and grammar analysis on the left, vertical productions in the center, and inferred
symbols and derivation testing on the right. Sidebars can be collapsed.
The aⁿbⁿ example uses S → aSb, Λ (n ≥ 0).

Add production is available once, directly below the production rows.
Enter in a production's right-hand field remains a shortcut. The left
sidebar contains Workspace and grammar analysis.
