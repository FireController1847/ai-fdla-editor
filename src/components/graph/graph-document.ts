import { GRID, WIDTH, HEIGHT, parseAlphabet, type GraphMachine, type GraphRules, type State, type Transition } from './model.ts';

export const GRAPH_FORMAT = 'fdla-editor.graph';
export const GRAPH_VERSION = 1;
export const MAX_FILE_BYTES = 16 * 1024 * 1024;
export type GraphKind = GraphRules['kind'];
export const graphApp = (kind: GraphKind) => kind === 'fa' ? 'finite-automata' : 'transition-graph';

export interface GraphDocument {
  format: typeof GRAPH_FORMAT;
  version: typeof GRAPH_VERSION;
  kind: GraphKind;
  graph: GraphMachine;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a graph object.');
  return value as Record<string, unknown>;
}
function array(value: unknown, name: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(name + ' must be an array.');
  return value;
}
function integer(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > Number.MAX_SAFE_INTEGER - 128) {
    throw new Error(name + ' must be a nonnegative safe integer.');
  }
  return value;
}
function string(value: unknown, name: string): string {
  if (typeof value !== 'string') throw new Error(name + ' must be a string.');
  return value;
}
function coordinate(value: unknown, limit: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value % GRID !== 0 || value < 96 || value > limit - 96) {
    throw new Error('State positions must lie on the editable snap grid.');
  }
  return value;
}

// Validate the document's representability, not whether the language model is
// complete. Incomplete FAs are legitimate drafts and must round-trip.
export function decodeGraph(value: unknown, kind: GraphKind): GraphDocument {
  const envelope = record(value);
  if (envelope.format !== GRAPH_FORMAT || envelope.version !== GRAPH_VERSION) throw new Error('Unsupported FDLA graph format or version.');
  if (envelope.kind !== kind) throw new Error('This file belongs to the other graph editor.');
  const source = record(envelope.graph);
  const alphabet = array(source.alphabet, 'Alphabet').map(s => string(s, 'Alphabet symbol'));
  const checked = parseAlphabet(alphabet.join(''));
  if (checked.length !== alphabet.length || checked.some((s, i) => s !== alphabet[i])) throw new Error('Invalid alphabet symbols.');
  const rawStates = array(source.states, 'States');
  if (rawStates.length > 64) throw new Error('At most 64 states are supported.');
  const states: State[] = rawStates.map(value => {
    const s = record(value);
    const id = integer(s.id, 'State ID');
    const name = string(s.name, 'State name');
    if (!name || name !== name.trim() || Array.from(name).length > 7) throw new Error('State names must contain 1–7 characters.');
    if (typeof s.final !== 'boolean') throw new Error('Final designation must be boolean.');
    return { id, name, x: coordinate(s.x, WIDTH), y: coordinate(s.y, HEIGHT), final: s.final };
  });
  const ids = new Set(states.map(s => s.id));
  if (ids.size !== states.length || new Set(states.map(s => s.name)).size !== states.length) throw new Error('State IDs and names must be unique.');
  for (let i = 0; i < states.length; i++) for (let j = i + 1; j < states.length; j++) {
    if (Math.hypot(states[i].x - states[j].x, states[i].y - states[j].y) < GRID * 4) throw new Error('States overlap or are too close together.');
  }
  const starts = array(source.starts, 'Start states').map(s => integer(s, 'Start state ID'));
  if (new Set(starts).size !== starts.length || starts.some(id => !ids.has(id)) ||
      (kind === 'fa' && starts.length > 1)) throw new Error('Invalid start designations.');
  const used = new Set<string>();
  const transitions: Transition[] = array(source.transitions, 'Transitions').map(value => {
    const t = record(value);
    const from = integer(t.from, 'Source ID'), to = integer(t.to, 'Destination ID');
    const symbol = string(t.symbol, 'Transition label');
    if (!ids.has(from) || !ids.has(to)) throw new Error('Transition endpoint does not exist.');
    if (kind === 'fa' ? !alphabet.includes(symbol) :
        Array.from(symbol).length > 64 || Array.from(symbol).some(s => !alphabet.includes(s))) throw new Error('Invalid transition label.');
    const key = JSON.stringify(kind === 'fa' ? [from, symbol] : [from, to, symbol]);
    if (used.has(key)) throw new Error(kind === 'fa' ? 'Duplicate or nondeterministic FA transition.' : 'Duplicate TG transition.');
    used.add(key);
    return { from, to, symbol };
  });
  const nextId = integer(source.nextId, 'Next state ID');
  if (states.some(s => s.id >= nextId)) throw new Error('Next state ID must exceed existing IDs.');
  return { format: GRAPH_FORMAT, version: GRAPH_VERSION, kind, graph: { alphabet, states, starts, transitions, nextId } };
}

export function encodeGraph(machine: GraphMachine, kind: GraphKind): GraphDocument {
  // Reconstruct plain validated objects (never send Vue proxies to IndexedDB).
  return decodeGraph({ format: GRAPH_FORMAT, version: GRAPH_VERSION, kind, graph: machine }, kind);
}
export async function readGraphFile(file: File, kind: GraphKind): Promise<GraphDocument> {
  if (file.size > MAX_FILE_BYTES) throw new Error('Graph JSON files must be no larger than 16 MiB.');
  let value: unknown;
  try { value = JSON.parse(await file.text()); }
  catch { throw new Error('The selected file is not valid JSON.'); }
  return decodeGraph(value, kind);
}
export function downloadGraph(machine: GraphMachine, kind: GraphKind): void {
  const document = encodeGraph(machine, kind);
  const blob = new Blob([JSON.stringify(document, null, 2) + '\n'], { type: 'application/json' });
  if (blob.size > MAX_FILE_BYTES) throw new Error('Graph exceeds the 16 MiB export limit.');
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = graphApp(kind) + '.json';
  window.document.body.append(link);
  try { link.click(); }
  finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
