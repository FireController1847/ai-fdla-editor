# Graph JSON and local drafts

Save downloads a standalone JSON document. Load validates a file and requires
an explicit Load and replace action. New creates an empty graph after
confirmation. Example also requires confirmation. All replacements become the local
draft. The same document envelope is used for IndexedDB and file exchange.

Example:

    {
      "format": "fdla-editor.graph",
      "version": 1,
      "kind": "fa",
      "graph": {
        "alphabet": ["a"],
        "states": [{ "id": 0, "name": "q0", "x": 720, "y": 480, "final": true }],
        "starts": [0],
        "transitions": [{ "from": 0, "to": 0, "symbol": "a" }],
        "nextId": 1
      }
    }

kind is fa or tg. A TG null label is the empty string, not the display marker
Λ. State coordinates are logical snap-grid positions; start and final
designations are explicit. The format intentionally excludes viewport,
selection, test words, and other transient controls. Files are limited to
16 MiB. Decoding reconstructs plain objects and checks version, kind,
inferred alphabet, ID uniqueness, labels, endpoints, grid bounds, separation
and transition restrictions. The v1 alphabet array remains in exports for
compatibility, but its contents are recalculated from transitions on import
and local hydration. Previously declared symbols unused by any edge are
therefore not retained; test words do not change the inferred alphabet. An incomplete FA (missing destinations) is a valid
draft, not an invalid document. Unsupported or malformed input never
replaces the editor. There is no FA/TG conversion during import.

The editor waits for hydration, then autosaves graph mutations through
WorkspaceDataApi.commit using featureState keys [workspaceId, app] and
payload equal to the document above. FA and TG use different app keys.
Writes are serialized and coalesced; expectedRevision protects against
cross-tab races. Another tab's draft commit stops local autosave rather than
silently overwriting either version. Export the in-memory draft before
reloading if this happens. A corrupt or unsupported saved payload is not
overwritten; an in-memory editor remains available for export. The status
indicator distinguishes saving, saved and failed states. Visibility changes
request a final save, but browser shutdown can interrupt pending transactions.

No schema upgrade or direct feature-level IndexedDB access is required.
