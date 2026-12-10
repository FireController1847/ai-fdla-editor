import { array, id, object, text, envelope } from '../workspace/document.ts';
import { GRID, WIDTH, HEIGHT, type GraphMachine, type State } from '../graph/model.ts';
import { OPERATIONS as PDA_OPS, sync as syncPda, type PdaMachine, type PdaState, type Mode } from '../../features/pushdown-automata/model.ts';
import { OPERATIONS as POST_OPS, sync as syncPost, type PostMachineModel, type PostState } from '../../features/post-machine/model.ts';
export const PDA_MODES: readonly Mode[] = ['pda', 'dpda', '2pda'];
function position(value: unknown, limit: number): number {
  const n = id(value);
  if (n % GRID || n < 96 || n > limit - 96) throw new Error('Invalid state position.');
  return n;
}
// Structural storage validation is distinct from execution validation:
// unfinished instructions and temporarily mismatched edges remain editable.
export function decodeInstructionGraph<T extends State>(value: unknown, decodeState: (s: Record<string, unknown>, state: State) => T, maxLabelLength = 2): GraphMachine & { states: T[] } {
  const source = object(value);
  const states = array(source.states, 64).map(raw => {
    const s = object(raw);
    const name = text(s.name, 16);
    if (!name) throw new Error('Missing state name.');
    return decodeState(s, { id: id(s.id), name, x: position(s.x, WIDTH), y: position(s.y, HEIGHT), final: false });
  });
  const ids = new Set(states.map(s => s.id));
  if (ids.size !== states.length || new Set(states.map(s => s.name)).size !== states.length) throw new Error('Duplicate state ID or name.');
  for (let i = 0; i < states.length; i++) for (let j = i + 1; j < states.length; j++) {
    if (Math.hypot(states[i].x - states[j].x, states[i].y - states[j].y) < GRID * 4) throw new Error('Overlapping states.');
  }
  const transitions = array(source.transitions, 65536).map(raw => {
    const t = object(raw), from = id(t.from), to = id(t.to), symbol = text(t.symbol, maxLabelLength);
    if (!ids.has(from) || !ids.has(to)) throw new Error('Missing transition endpoint.');
    return { from, to, symbol };
  });
  const nextId = id(source.nextId);
  if (states.some(s => s.id >= nextId)) throw new Error('Invalid next state ID.');
  return { states, transitions, nextId, starts: [], alphabet: [] };
}
function pda(value: unknown): PdaMachine {
  const result = decodeInstructionGraph(value, (s, state): PdaState => {
    const operation = PDA_OPS.find(op => op === s.operation);
    if (!operation || (s.stack !== 1 && s.stack !== 2)) throw new Error('Invalid PDA instruction.');
    return { ...state, operation, stack: s.stack, symbol: text(s.symbol, 2) };
  });
  syncPda(result); return result;
}
function post(value: unknown): PostMachineModel {
  const result = decodeInstructionGraph(value, (s, state): PostState => {
    const operation = POST_OPS.find(op => op === s.operation);
    if (!operation) throw new Error('Invalid Post Machine instruction.');
    return { ...state, operation, symbol: text(s.symbol, 2) };
  });
  syncPost(result); return result;
}
export interface PdaDocument { format: 'fdla-editor.workspace'; version: 1; kind: 'pda'; active: Mode; variants: Record<Mode, PdaMachine> }
export function decodePda(value: unknown): PdaDocument {
  const d = envelope(value, 'pda'), variants = object(d.variants);
  const active = PDA_MODES.find(mode => mode === d.active);
  if (!active) throw new Error('Invalid PDA variant.');
  return { format: 'fdla-editor.workspace', version: 1, kind: 'pda', active, variants: { pda: pda(variants.pda), dpda: pda(variants.dpda), '2pda': pda(variants['2pda']) } };
}
export interface PostDocument { format: 'fdla-editor.workspace'; version: 1; kind: 'post'; machine: PostMachineModel; excluded: string[] }
export function decodePost(value: unknown): PostDocument {
  const d = envelope(value, 'post'), machine = post(d.machine);
  const excluded = [...new Set(array(d.excluded, 65536).map(s => text(s, 2)))].filter(s => machine.alphabet.includes(s));
  return { format: 'fdla-editor.workspace', version: 1, kind: 'post', machine, excluded };
}
