# Workspace data

FDLA Editor's browser-local persistence foundation is adapted from Dynamic Learner. It uses its own database (`fdla-editor-data`, version 1) and BroadcastChannel (`fdla-editor.data.v1`). No Dynamic Learner content, migrations, or feature-specific data models are imported.

## Ownership

- `src/core/data/indexeddb.ts`: IndexedDB schema, atomic transactions, optimistic record revisions, workspace generations and ownership, bounded change journal, notifications and raw recovery.
- `src/core/data/local-identities.ts`: validated device-local guest and identity directory. This is not authentication. Identity management UI is not exposed.
- `src/app/data/data-api.ts`: workspace-facing operations, snapshots, restore staging, and revision checks.
- `src/app/workspace.ts`: shared application instance, nonblocking initialization, and reactive storage status.

The application initializes a guest workspace. FA and TG automatically save their independent graph drafts in featureState; other editors remain in memory. Existing active-tab and theme choices continue to use localStorage. IndexedDB failure does not prevent the current editors from running.

## Schema

| Store | Primary key | Purpose |
| --- | --- | --- |
| control | key | Active workspace and identity directory |
| workspaceMeta | id | Owner, creation timestamp, commit sequence, authored revision |
| libraryNodes | workspaceId, app, id | Shared library hierarchy (reserved) |
| collections | workspaceId, app, parentId | Ordered collection membership (reserved) |
| featureState | workspaceId, app | App-wide authored or session state (FA/TG drafts) |
| workspaceRecords | workspaceId, app, id | General per-feature records |
| changeJournal | workspaceId, commitSequence | Last 1,000 committed changes |

FA/TG use the versioned graph document schema described in [graph JSON and local drafts](graph-document.md). Other feature domains must validate persisted values from unknown, own migrations and use named data commands. Do not introduce direct IndexedDB access in feature components.

## Using the API

Wait for `workspaceData.ready()` before accessing its active workspace ID. Read records and revisions, then commit put/delete/assert operations with the expected revision (null means the record must not exist). A transaction includes its metadata and journal entry; conflicting edits abort rather than silently overwrite data. Use the exists operation for parent constraints. Use authored=false only for non-authored changes.

Use initialSnapshot() to hydrate records and capture revisions atomically. Cross-tab subscribers receive only committed changes; refresh(lastSeenCommitSequence) can recover journal events or signal a reload. Explicitly adopt a newly loaded snapshot only after reconciling local drafts. FA/TG observe remote draft commits and stop autosave on conflicts; they do not automatically merge divergent drafts.

## Recovery

The provider retains prior generations on replacement and supports raw rescue exports, including unknown stores, for diagnosis. The API's replaceWorkspace() stages a new generation and checks the expected identity and commit sequence before activation; feature callers must validate payloads and obtain explicit confirmation first. Raw rescue is not an importable backup. There are no backup, restore, account, or reset controls in the UI yet.

Unsupported schemas and invalid metadata must not be silently overwritten. Reload after an incompatible database upgrade. The data layer is local to the browser origin; clearing site data can erase it.

## Dialog infrastructure

Use `src/components/popup-dialog.ts` for accessible native modal dialogs (title, heading ID, configurable width, content slot, close event, return focus). `use-dialog.ts` provides the shared native dialog lifecycle. The Theme menu uses this component with Dynamic Learner's Follow system, light role, dark role and manual theme settings, mapped to Fluent tokens.

CFG, PDA, Post Machine, and Turing Machine now share the revision-checked draft hook with FA/TG. CFG saves raw production rows; PDA saves all three variant graphs and active variant in a single featureState record; PM saves its graph and store-only symbol exclusions. These records use the fdla-editor.workspace version 1 envelope. Existing FA/TG graph envelopes and keys are unchanged. All editors use the shared example dialog. TM uses the same versioned envelope and draft hook, saving its graph and tape-only symbol exclusions. RE has no persistence.
