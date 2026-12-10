# Shared editor workspaces

Every implemented editor uses the same example chooser. FA, TG, CFG, PDA
and PM offer New, Save, Load, Example and a local autosave status. RE only
uses the chooser. TM is not implemented yet.

FA/TG retain their fdla-editor.graph v1 format. CFG, PDA and PM use
fdla-editor.workspace v1 with kind cfg, pda or post respectively. CFG
stores rows, PDA stores variants (pda, dpda, 2pda) and active, PM stores
machine and excluded. Imports validate shape, type, size and graph geometry
before replacement, but allow incomplete draft content. Derived alphabets
are recalculated. Test words and trace positions are not persisted.
PDA files replace all three variants; New and Example affect only the active
variant. No database schema upgrade. Shared revision checks prevent silent
cross-tab overwrites; save a JSON copy before reloading on conflict.

Instruction numbers are derived by operation and ascending state ID, so
deletion or changing instruction type may renumber the visible identifiers.
START and halt nodes remain unnumbered. Underlying IDs are unchanged.
