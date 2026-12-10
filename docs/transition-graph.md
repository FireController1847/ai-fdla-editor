# Transition Graph workspace

The September 8 course definition permits one or more start states, zero
or more final states, and nondeterministic edges labeled by finite words
over the alphabet, including the null word Λ. There is no total-transition
requirement. A word is accepted if some path from a start to a final state
consumes the entire word; a missing path rejects it.

The editor shares the FA graph canvas, routing, tools, context menus,
panning, zooming, maximization, and popup dialogs. It does not share FA's
deterministic transition constraints. Enter a word (or Λ, ʌ, or an empty
label) in the transition tool, then click source and destination. Repeated
labels may lead to different destinations. Identical edges are deduplicated.
Right-click a state to add or remove its start designation; the last start
cannot be removed while states remain. Right-click edges to edit labels
or remove them. Properties and the transition list are on-demand dialogs.

Membership searches configurations (state, consumed input length) with
breadth-first reachability. Revisiting a configuration is unnecessary,
so null cycles terminate. An accepted input exposes one shortest path by
edge count; a rejected input displays that no accepting path exists.
This is not a visualization of every nondeterministic branch.

Practical limits: 64 states, 16 alphabet symbols (letters/digits), 64
symbols per transition label, 512 characters per test word, a 1440 × 960
logical grid with 24-unit snapping. These are interface limits rather
than mathematical restrictions. No generalized regex-labeled edges,
model conversion or undo/redo in this pass. Graph drafts are saved locally.

## Quick editing and validation

Select an edge or label to edit existing word labels in the details panel.
Press Enter or leave the field to apply; invalid edits preserve the old label.
Check graph reports structural issues and Locate centers the affected item.
Missing transitions, multiple start states, null transitions and nondeterminism
are valid TG behavior and are not highlighted as errors.

See [graph JSON and local drafts](graph-document.md) for file format and autosave behavior.

The input alphabet is inferred from the individual symbols in all edge labels.
Null edges contribute no symbols; a null-only TG is supported. Enter new
letters or digits directly in the transition label field, without declaring
an alphabet first. Deleting a symbol's last occurrence removes it from the
inferred alphabet.

The EVEN-EVEN example accepts words over {a,b} with both symbol counts even,
regardless of order, including Λ. The four states track the two parities.
