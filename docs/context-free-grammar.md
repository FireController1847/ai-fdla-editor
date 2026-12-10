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
deduplicated in the parsed grammar. Declare individual symbols explicitly.
Nonterminals are single uppercase letters in this initial editor, with S fixed
as start; terminals are individual letters or digits disjoint from nonterminals.
A declared nonterminal without productions is permitted; it may be unproductive.

Structural validation identifies invalid production rows and symbol declarations.
The Check grammar dialog locates errors. Nullable, unproductive and unreachable
sets are computed by fixed-point algorithms; a valid grammar can generate the
empty language. These analysis results are not structural errors.

Membership uses Earley chart recognition with one parse witness per item;
unit cycles, null productions, left recursion and ambiguity do not require
normal-form conversion. Accepted inputs show one leftmost derivation (October 27
notes), highlighting the production row used at each step. This does not decide
grammar ambiguity or enumerate all derivations. Word length is limited to
64 symbols, chart size to 40,000 items and work to 600,000 insertion attempts.
A resource limit reports unknown, not rejected. Derivation display is limited
to 300 production steps and 1,024 frontier symbols, independently of recognition.
Additional UI limits: 64 rows, 128 distinct alternatives, 64 symbols per RHS,
32 symbols per alphabet. All are implementation limits, not CFG restrictions.

Uses the existing PopupDialog for confirmation and validation. Grammar state
is independent of FA/TG and retained while switching tabs; persistence,
normal-form transformations, grammar conversion and parse-tree visualization
are not included in this first release.
