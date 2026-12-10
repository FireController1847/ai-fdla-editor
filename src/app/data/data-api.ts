import {
  DATABASE_VERSION, DataApiError, IndexedDataStore, dataPrimaryKey,
  type DataChange, type DataCommit, type DataOperation, type IndexedRow,
} from '../../core/data/indexeddb.ts';
import { type IdentityDirectory, selectedIdentity, readIdentityDirectory } from '../../core/data/local-identities.ts';
import { createId, isValidId } from '../../core/ids.ts';

export const WORKSPACE_RECORD_STORES = ['libraryNodes', 'collections', 'featureState', 'workspaceRecords'] as const;
export type WorkspaceRecordStore = typeof WORKSPACE_RECORD_STORES[number];
export type WorkspaceOperation = DataOperation & { store: WorkspaceRecordStore };
export interface Versioned<T> { value: T; revision: number }
export interface WorkspaceSnapshot {
  workspaceId: string;
  identity: IdentityDirectory;
  revisions: { commitSequence: number; authoredRevision: number };
  readOnly: boolean;
  records: Array<{ store: WorkspaceRecordStore; key: IDBValidKey; value: IndexedRow; revision: number }>;
}

function recordStore(value: unknown): value is WorkspaceRecordStore {
  return WORKSPACE_RECORD_STORES.some(store => store === value);
}

function revision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** Application-facing storage boundary; callers own feature payload validation. */
export class WorkspaceDataApi {
  private readonly store = new IndexedDataStore();
  private workspaceId: string | null = null;
  private initialization: Promise<void> | null = null;

  ready(): Promise<void> {
    if (!this.initialization) {
      this.initialization = this.initialize().catch(error => {
        this.initialization = null;
        throw error;
      });
    }
    return this.initialization;
  }

  private async initialize(): Promise<void> {
    await this.store.open();
    let id = await this.store.activeWorkspaceId();
    if (!id) {
      if (this.store.databaseVersion !== DATABASE_VERSION ||
          (await this.store.all('workspaceMeta')).length) {
        throw new DataApiError('validation', 'The active workspace is missing. Existing data has been preserved.');
      }
      try { await this.store.activate(createId(), null, new Date().toISOString()); }
      catch (error) {
        if (!(error instanceof DataApiError) || error.code !== 'conflict') throw error;
      }
      id = await this.store.activeWorkspaceId();
    }
    if (!isValidId(id)) throw new DataApiError('validation', 'Invalid active workspace.');
    await this.store.ensureIdentityDirectory();
    const snapshot = await this.loadSnapshot(id);
    this.adoptSnapshot(snapshot);
  }

  private active(): string {
    if (!this.workspaceId) throw new DataApiError('unavailable', 'Workspace data is not initialized.');
    return this.workspaceId;
  }

  workspaceIdentity(): string { return this.active(); }

  subscribe(listener: (change: DataChange) => void): () => void { return this.store.subscribe(listener); }
  subscribeRemote(listener: (change: DataChange) => void): () => void { return this.store.subscribeRemote(listener); }
  subscribeUnavailable(listener: (message: string) => void): () => void { return this.store.subscribeUnavailable(listener); }

  private async loadSnapshot(id: string): Promise<WorkspaceSnapshot> {
    const data = await this.store.snapshot<IndexedRow>(['control', 'workspaceMeta', ...WORKSPACE_RECORD_STORES], id);
    const pointer = data.get('control')?.find(row => row.key === 'local');
    const identityRow = data.get('control')?.find(row => row.key === 'identity-directory');
    const identity = readIdentityDirectory(identityRow);
    const meta = data.get('workspaceMeta')?.find(row => row.id === id);
    if (pointer?.activeWorkspaceId !== id || selectedIdentity(identity).workspaceId !== id) {
      throw new DataApiError('conflict', 'The active workspace changed while loading.');
    }
    if (!meta || meta.ownerId !== identity.activeIdentityId || !revision(meta.commitSequence) || !revision(meta.authoredRevision)) {
      throw new DataApiError('validation', 'Invalid workspace metadata. Existing data has not been modified.');
    }
    const records = WORKSPACE_RECORD_STORES.flatMap(store => (data.get(store) ?? []).map(value => {
      if (value.workspaceId !== id || !revision(value.revision) || value.revision === 0) {
        throw new DataApiError('validation', 'Invalid workspace record revision or ownership.');
      }
      return { store, key: dataPrimaryKey(store, value), value, revision: value.revision };
    }));
    return { workspaceId: id, identity, revisions: { commitSequence: meta.commitSequence, authoredRevision: meta.authoredRevision },
      readOnly: this.store.databaseVersion !== DATABASE_VERSION, records };
  }

  async initialSnapshot(followActivePointer = false): Promise<WorkspaceSnapshot> {
    await this.ready();
    const id = followActivePointer ? await this.store.activeWorkspaceId() : this.active();
    if (!id) throw new DataApiError('not-found', 'No active workspace.');
    return this.loadSnapshot(id);
  }

  /** Adopt a validated snapshot only after local drafts have been reconciled. */
  adoptSnapshot(snapshot: WorkspaceSnapshot): void {
    this.workspaceId = snapshot.workspaceId;
    this.store.adoptIdentityContext(snapshot.identity);
  }

  async refresh(lastSeenCommitSequence: number): Promise<{ replaced: boolean; events: DataChange[] | null }> {
    await this.ready();
    const directory = await this.store.identityDirectory();
    if (selectedIdentity(directory).workspaceId !== this.active() ||
        await this.store.activeWorkspaceId() !== this.active()) return { replaced: true, events: null };
    return { replaced: false, events: await this.store.changesAfter(this.active(), lastSeenCommitSequence) };
  }

  async read(store: WorkspaceRecordStore, key: IDBValidKey): Promise<Versioned<IndexedRow> | null> {
    await this.ready();
    if (!Array.isArray(key) || key[0] !== this.active()) throw new DataApiError('validation', 'Invalid workspace key.');
    const value = await this.store.get<IndexedRow>(store, key);
    if (!value) return null;
    if (!revision(value.revision) || value.revision === 0 || value.workspaceId !== this.active()) {
      throw new DataApiError('validation', 'Invalid record metadata.');
    }
    return { value, revision: value.revision };
  }

  async list(store: WorkspaceRecordStore): Promise<Versioned<IndexedRow>[]> {
    await this.ready();
    const snapshot = await this.initialSnapshot();
    return snapshot.records.filter(record => record.store === store).map(({ value, revision }) => ({ value, revision }));
  }

  async commit(operations: readonly WorkspaceOperation[], scopes: readonly string[], authored = true): Promise<DataCommit> {
    await this.ready();
    if (operations.some(operation => !recordStore(operation.store))) throw new DataApiError('validation', 'Invalid workspace store.');
    return this.store.commit(this.active(), operations, { authored, scopes });
  }

  async revisions(): Promise<WorkspaceSnapshot['revisions']> {
    await this.ready();
    const value = await this.store.workspaceRevisions(this.active());
    if (!value) throw new DataApiError('not-found', 'Workspace metadata is missing.');
    return value;
  }

  async identityDirectory(): Promise<IdentityDirectory> { await this.ready(); return this.store.identityDirectory(); }

  async exportSnapshot(): Promise<WorkspaceSnapshot> { return this.initialSnapshot(); }

  async exportRawRescue(): Promise<string> {
    // Works even if normal workspace initialization failed.
    const { exportRawIndexedDb } = await import('../../core/data/indexeddb.ts');
    return JSON.stringify(await exportRawIndexedDb(), null, 2);
  }

  /**
   * Install a new generation after the caller validates feature schemas and
   * confirms replacement against the exact old identity and commit sequence.
   * Existing generations are preserved. No restore UI is exposed yet.
   */
  async replaceWorkspace(records: readonly { store: WorkspaceRecordStore; value: IndexedRow }[],
    expected: { workspaceId: string; identityId: string; commitSequence: number }): Promise<WorkspaceSnapshot> {
    await this.ready();
    if (expected.workspaceId !== this.active() || this.store.databaseVersion !== DATABASE_VERSION) {
      throw new DataApiError('conflict', 'Workspace changed or database version is unsupported.');
    }
    const id = createId();
    const operations: Extract<DataOperation, { type: 'put' }>[] = records.map(record => {
      if (!recordStore(record.store)) throw new DataApiError('validation', 'Invalid restore store.');
      const value = { ...record.value, workspaceId: id, revision: 1 };
      return { store: record.store, type: 'put', key: dataPrimaryKey(record.store, value), value, expectedRevision: null };
    });
    await this.store.stageRows(operations);
    const staged = await this.store.snapshot<IndexedRow>(WORKSPACE_RECORD_STORES, id);
    if ([...staged.values()].reduce((count, rows) => count + rows.length, 0) !== operations.length) {
      throw new DataApiError('validation', 'Staged workspace is incomplete.');
    }
    await this.store.activate(id, expected.workspaceId, new Date().toISOString(), {
      identityId: expected.identityId, commitSequence: expected.commitSequence,
    });
    const snapshot = await this.loadSnapshot(id);
    this.adoptSnapshot(snapshot);
    return snapshot;
  }

  close(): void { this.store.close(); this.workspaceId = null; this.initialization = null; }
}
