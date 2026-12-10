import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { workspaceData } from '../../app/workspace.ts';
import { DataApiError } from '../../core/data/indexeddb.ts';
import { decodeGraph, encodeGraph, graphApp, type GraphDocument, type GraphKind } from './graph-document.ts';
import type { GraphMachine } from './model.ts';

type SaveStatus = 'loading' | 'saving' | 'saved' | 'error';

/** Owns one revision-checked authored draft per feature and workspace. */
export function useGraphDraft(machine: Ref<GraphMachine>, kind: GraphKind, hydrate: (value: GraphMachine) => void) {
  const app = graphApp(kind);
  const scope = 'graph-draft:' + app;
  const ready = ref(false);
  const status = ref<SaveStatus>('loading');
  const error = ref('');
  let revision: number | null = null;
  let workspaceId = '';
  let persisted = '';
  let pending: GraphDocument | null = null;
  let saving = false;
  let blocked = false;
  let disposed = false;
  let unsubscribe: (() => void) | undefined;

  function fail(reason: unknown): void {
    blocked = true;
    status.value = 'error';
    error.value = reason instanceof DataApiError && reason.code === 'conflict'
      ? 'Another tab changed this draft. Export your work, then reload.'
      : (reason instanceof Error ? reason.message : String(reason)) + ' Local autosave is stopped; JSON export is available.';
  }

  async function drain(): Promise<void> {
    if (!ready.value || blocked || saving || !pending) return;
    saving = true;
    status.value = 'saving';
    try {
      while (pending && !blocked) {
        const document = pending;
        pending = null;
        const serialized = JSON.stringify(document);
        if (serialized === persisted) continue;
        if (workspaceData.workspaceIdentity() !== workspaceId) throw new DataApiError('conflict', 'Workspace changed.');
        await workspaceData.commit([{
          store: 'featureState', type: 'put', key: [workspaceId, app],
          value: { workspaceId, app, payload: document }, expectedRevision: revision
        }], [scope]);
        revision = (revision ?? 0) + 1;
        persisted = serialized;
      }
      if (!blocked) status.value = 'saved';
    } catch (reason) { fail(reason); }
    finally { saving = false; }
  }

  function schedule(): void {
    if (!ready.value || blocked || disposed) return;
    try { pending = encodeGraph(machine.value, kind); }
    catch (reason) { fail(reason); return; }
    void drain();
  }

  onMounted(async () => {
    try {
      await workspaceData.ready();
      if (disposed) return;
      workspaceId = workspaceData.workspaceIdentity();
      const saved = await workspaceData.read('featureState', [workspaceId, app]);
      if (disposed) return;
      if (saved) {
        const document = decodeGraph(saved.value.payload, kind);
        revision = saved.revision;
        persisted = JSON.stringify(document);
        hydrate(document.graph);
      }
      // Protect stale tabs from overwriting newer drafts. The storage layer's
      // expected revision also protects against missed broadcasts/races.
      unsubscribe = workspaceData.subscribeRemote(change => {
        if (change.workspaceId === workspaceId && change.scopes.includes(scope)) {
          fail(new DataApiError('conflict', 'Draft changed remotely.'));
        }
      });
      status.value = 'saved';
    } catch (reason) { fail(reason); }
    finally {
      if (!disposed) {
        ready.value = true;
        if (!blocked && revision === null) schedule();
      }
    }
  });
  // Vue batches mutations in one synchronous interaction. While a transaction
  // runs, newer snapshots coalesce; never overwrite the in-flight revision.
  watch(machine, schedule, { deep: true });
  const flush = () => { if (document.visibilityState === 'hidden') schedule(); };
  onMounted(() => document.addEventListener('visibilitychange', flush));
  onBeforeUnmount(() => {
    schedule();
    disposed = true;
    unsubscribe?.();
    document.removeEventListener('visibilitychange', flush);
  });
  return { ready, status, error };
}
