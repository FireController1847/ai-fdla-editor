import { instructionName } from '../../components/machines/instruction-name.ts';
import { centerExample, addState, removeState, type GraphMachine, type GraphDiagnostic, type State, type Point, type Transition } from '../../components/graph/model.ts';

export type Operation = 'START' | 'READ' | 'ADD' | 'ACCEPT' | 'REJECT';
export const OPERATIONS: readonly Operation[] = ['START', 'READ', 'ADD', 'ACCEPT', 'REJECT'];
export const BLANK = 'Δ';
export interface PostState extends State { operation: Operation; symbol: string }
export interface PostMachineModel extends GraphMachine { states: PostState[] }
export const halt = (op: Operation): boolean => op === 'ACCEPT' || op === 'REJECT';
export const isSymbol = (s: string): boolean => /^[\p{L}\p{N}]$/u.test(s) && !['Λ', 'ʌ', BLANK].includes(s);
export const branching = (op: Operation): boolean => op === 'READ';
export const normalizeLabel = (s: string): string => ['', 'Λ', 'ʌ', '□', BLANK].includes(s) ? BLANK : s;
export function emptyPost(): PostMachineModel { return { alphabet: [], states: [], starts: [], transitions: [], nextId: 0 }; }

// ADD can introduce auxiliary characters. Infer input symbols from READ
// branches; an optional input restriction distinguishes work-only symbols.
export function sync(machine: PostMachineModel): void {
  machine.starts = machine.states.filter(s => s.operation === 'START').map(s => s.id);
  for (const s of machine.states) s.final = s.operation === 'ACCEPT';
  const read = new Set(machine.states.filter(s => s.operation === 'READ').map(s => s.id));
  machine.alphabet = [...new Set(machine.transitions.filter(t => read.has(t.from) && isSymbol(t.symbol)).map(t => t.symbol))].sort();
}
export function storeAlphabet(machine: PostMachineModel): string[] {
  return [...new Set([...machine.alphabet, ...machine.states.filter(s => s.operation === 'ADD').map(s => s.symbol)].filter(isSymbol))].sort();
}
export function place(machine: PostMachineModel, point: Point, operation: Operation): PostState | null {
  if (operation === 'START' && machine.states.some(s => s.operation === 'START')) return null;
  const state = addState(machine, point, operation === 'ACCEPT');
  if (!state) return null;
  const node = Object.assign(state, { operation, symbol: 'X' });
  sync(machine);
  return node;
}
export function deleteNode(machine: PostMachineModel, id: number): void { removeState(machine, id); sync(machine); }
function edgeIssue(machine: PostMachineModel, edge: Transition): string {
  const from = machine.states.find(s => s.id === edge.from), to = machine.states.find(s => s.id === edge.to);
  if (!from || !to) return 'Missing endpoint.';
  if (to.operation === 'START') return 'START cannot have incoming transitions.';
  if (halt(from.operation)) return 'Halt states cannot have outgoing transitions.';
  if (from.operation === 'READ' ? edge.symbol !== BLANK && !isSymbol(edge.symbol) : edge.symbol !== '') return 'Label must match the source operation.';
  return '';
}
export function connect(machine: PostMachineModel, from: number, to: number, input: string): string {
  const source = machine.states.find(s => s.id === from);
  if (!source) return 'Select a source instruction.';
  const symbol = source.operation === 'READ' ? normalizeLabel(input) : '';
  const edge = { from, to, symbol };
  const error = edgeIssue(machine, edge);
  if (error) return error;
  const outgoing = machine.transitions.filter(t => t.from === from);
  if (source.operation !== 'READ' && outgoing.length) return source.operation + ' has exactly one exit.';
  if (outgoing.some(t => t.symbol === symbol)) return 'READ already has an exit for ' + symbol + '.';
  machine.transitions.push(edge);
  sync(machine);
  return '';
}
export function diagnostics(machine: PostMachineModel): GraphDiagnostic[] {
  const issues: GraphDiagnostic[] = [];
  if (machine.states.filter(s => s.operation === 'START').length !== 1) issues.push({ message: 'Exactly one START is required.' });
  for (const s of machine.states) {
    const outgoing = machine.transitions.filter(t => t.from === s.id);
    const problem = (message: string) => issues.push({ message: instructionName(s, machine.states) + ' · ' + message, target: { kind: 'state', id: s.id } });
    if (s.operation === 'ADD' && !isSymbol(s.symbol)) problem('ADD needs one store character.');
    if ((s.operation === 'ADD' || s.operation === 'START') && outgoing.length !== 1) problem(s.operation + ' needs exactly one exit.');
    if (s.operation === 'READ' && new Set(outgoing.map(t => t.symbol)).size !== outgoing.length) problem('READ branches must have distinct symbols.');
  }
  for (const edge of machine.transitions) {
    const message = edgeIssue(machine, edge);
    if (message) issues.push({ message, target: { kind: 'edge', from: edge.from, to: edge.to } });
  }
  return issues;
}

export interface Configuration { state: number; store: string[]; action: string }
export interface PostResult { status: 'accepted' | 'rejected' | 'loop' | 'unknown' | 'invalid'; message: string; path: Configuration[] }
const MAX_STEPS = 12000, MAX_STORE = 512, MAX_INPUT = 128;
export function simulate(machine: PostMachineModel, input: string, excluded: readonly string[] = []): PostResult {
  const path: Configuration[] = [];
  const finish = (status: PostResult['status'], message: string): PostResult => ({ status, message, path });
  if (diagnostics(machine).length) return finish('invalid', 'Check the graph before testing.');
  let store = Array.from(['Λ', 'ʌ', BLANK].includes(input) ? '' : input);
  if (store.length > MAX_INPUT) return finish('unknown', 'Input exceeds 128 symbols.');
  const outside = store.find(s => !machine.alphabet.includes(s) || excluded.includes(s));
  if (outside !== undefined) return finish('rejected', 'Outside input alphabet: ' + outside);
  const states = new Map(machine.states.map(s => [s.id, s]));
  const edges = new Map<number, Map<string, number>>();
  for (const t of machine.transitions) {
    const exits = edges.get(t.from) ?? new Map<string, number>();
    exits.set(t.symbol, t.to); edges.set(t.from, exits);
  }
  let state = machine.starts[0], action = 'Initial store';
  const seen = new Set<string>();
  for (let step = 0; step < MAX_STEPS; step++) {
    path.push({ state, store, action });
    const node = states.get(state)!;
    if (node.operation === 'ACCEPT') return finish('accepted', 'Accepted');
    if (node.operation === 'REJECT') return finish('rejected', 'Reached REJECT.');
    const key = JSON.stringify([state, store]);
    if (seen.has(key)) return finish('loop', 'Repeated configuration — machine loops.');
    seen.add(key);
    let label = '';
    if (node.operation === 'READ') {
      label = store[0] ?? BLANK;
      store = store.slice(1);
      action = 'READ ' + label;
    } else if (node.operation === 'ADD') {
      if (store.length >= MAX_STORE) return finish('unknown', 'Store limit reached; result undetermined.');
      store = [...store, node.symbol];
      action = 'ADD ' + node.symbol;
    } else action = 'START';
    const next = edges.get(state)?.get(label);
    if (next === undefined) {
      // Preserve the queue after a failed READ in the terminal trace row.
      path.push({ state, store, action: action + ' — no matching exit' });
      return finish('rejected', 'No matching READ exit.');
    }
    state = next;
  }
  path.push({ state, store, action });
  return finish('unknown', 'Step limit reached; result undetermined.');
}

// Example: even-length unary words (aa)*, including the empty word.
export function examplePost(): PostMachineModel {
  const machine = emptyPost();
  const specs: [Operation, number, number][] = [
    ['START', 288, 240], ['READ', 504, 240], ['READ', 744, 240],
    ['ACCEPT', 504, 480], ['REJECT', 744, 480]
  ];
  for (const [op,x,y] of specs) place(machine, { x,y }, op);
  for (const [from,to,label] of [[0,1,''],[1,2,'a'],[2,1,'a'],[1,3,BLANK],[2,4,BLANK]] as [number,number,string][]) connect(machine, from,to,label);
  return centerExample(machine);
}
