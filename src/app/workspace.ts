import { readonly, ref } from 'vue';
import { WorkspaceDataApi } from './data/data-api.ts';

export const workspaceData = new WorkspaceDataApi();
const status = ref<'idle' | 'loading' | 'ready' | 'unavailable'>('idle');
const failure = ref<string | null>(null);
let pending: Promise<void> | null = null;

export function initializeWorkspace(): Promise<void> {
  if (pending) return pending;
  if (status.value === 'ready') return Promise.resolve();
  status.value = 'loading';
  failure.value = null;
  pending = workspaceData.ready().then(() => {
    status.value = 'ready';
  }).catch((error: unknown) => {
    failure.value = error instanceof Error ? error.message : 'Workspace storage is unavailable.';
    status.value = 'unavailable';
    console.warn('FDLA workspace storage is unavailable; unsaved editors remain usable.', error);
  }).finally(() => { pending = null; });
  return pending;
}

workspaceData.subscribeUnavailable(message => {
  status.value = 'unavailable';
  failure.value = message;
});

export function useWorkspace() {
  return { data: workspaceData, status: readonly(status), failure: readonly(failure), initialize: initializeWorkspace };
}
