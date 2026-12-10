import type { Ref } from 'vue';
import { useDraft } from '../workspace/use-draft.ts';
import { decodeGraph, encodeGraph, graphApp, type GraphKind } from './graph-document.ts';
import type { GraphMachine } from './model.ts';

export function useGraphDraft(machine: Ref<GraphMachine>, kind: GraphKind, hydrate: (value: GraphMachine) => void) {
  return useDraft(graphApp(kind), machine, () => encodeGraph(machine.value, kind),
    value => decodeGraph(value, kind), value => hydrate(value.graph));
}
