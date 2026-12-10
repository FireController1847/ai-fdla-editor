import { addState, removeState, type GraphMachine, type GraphDiagnostic, type State, type Point, type Transition } from '../../components/graph/model.ts';

export const BLANK = 'Δ';
export const OPERATIONS = ['START', 'STATE', 'ACCEPT', 'REJECT'] as const;
export type Operation = typeof OPERATIONS[number];
export type Direction = 'L' | 'R';
export interface Instruction { read: string; write: string; move: Direction }
export interface TuringState extends State { operation: Operation }
export interface TuringMachineModel extends GraphMachine { states: TuringState[] }

export const halt = (op: Operation) => op === 'ACCEPT' || op === 'REJECT';
export const isSymbol = (s: string) => /^[\p{L}\p{N}]$/u.test(s) && !['Λ', 'ʌ', BLANK].includes(s);
export const normalizeSymbol = (s: string) => ['', 'Λ', 'ʌ', '□', BLANK].includes(s) ? BLANK : s;
export const normalizeInput = (s: string) => ['Λ', 'ʌ', BLANK].includes(s) ? '' : s;
export function instructionLabel(i: Instruction): string { return i.read + '/' + i.write + '/' + i.move; }
export function parseInstruction(label: string): Instruction | null {
  const parts = label.split('/');
  if (parts.length !== 3) return null;
  const [read, write, move] = parts;
  if (!(read === BLANK || isSymbol(read)) || !(write === BLANK || isSymbol(write)) || (move !== 'L' && move !== 'R')) return null;
  return { read, write, move };
}
export function displayInstruction(label: string): string {
  const i = parseInstruction(label);
  return i ? i.read + '→' + i.write + ',' + i.move : label;
}
export function emptyTuring(): TuringMachineModel { return { alphabet: [], states: [], starts: [], transitions: [], nextId: 0 }; }
export function sync(machine: TuringMachineModel): void {
  machine.starts = machine.states.filter(s => s.operation === 'START').map(s => s.id);
  for (const s of machine.states) s.final = s.operation === 'ACCEPT';
  machine.alphabet = [...new Set(machine.transitions.flatMap(t => {
    const i = parseInstruction(t.symbol);
    return i && isSymbol(i.read) ? [i.read] : [];
  }))].sort();
}
export function tapeAlphabet(machine: TuringMachineModel): string[] {
  return [...new Set([BLANK, ...machine.transitions.flatMap(t => {
    const i = parseInstruction(t.symbol);
    return i ? [i.read, i.write] : [];
  })])].sort();
}
export function place(machine: TuringMachineModel, point: Point, operation: Operation): TuringState | null {
  if (operation === 'START' && machine.states.some(s => s.operation === 'START')) return null;
  const state = addState(machine, point, operation === 'ACCEPT');
  if (!state) return null;
  const node = Object.assign(state, { operation });
  sync(machine);
  return node;
}
export function deleteNode(machine: TuringMachineModel, id: number): void { removeState(machine, id); sync(machine); }
export function stateName(state: TuringState): string { return state.operation === 'STATE' ? state.name : state.operation; }
function edgeIssue(machine: TuringMachineModel, edge: Transition): string {
  const from = machine.states.find(s => s.id === edge.from);
  if (!from || !machine.states.some(s => s.id === edge.to)) return 'Missing endpoint.';
  if (halt(from.operation)) return 'Halt states cannot have outgoing transitions.';
  if (!parseInstruction(edge.symbol)) return 'Use one read symbol, one write symbol, and L or R.';
  return '';
}
export function connect(machine: TuringMachineModel, from: number, to: number, read: string, write: string, move: Direction): string {
  const instruction = { read: normalizeSymbol(read), write: normalizeSymbol(write), move };
  const edge = { from, to, symbol: instructionLabel(instruction) };
  const error = edgeIssue(machine, edge);
  if (error) return error;
  if (machine.transitions.some(t => t.from === from && parseInstruction(t.symbol)?.read === instruction.read)) return 'That state already reads ' + instruction.read + '.';
  machine.transitions.push(edge); sync(machine); return '';
}
export function replaceInstruction(machine: TuringMachineModel, edge: Transition, read: string, write: string, move: Direction): string {
  const index = machine.transitions.findIndex(t => t.from === edge.from && t.to === edge.to && t.symbol === edge.symbol);
  if (index < 0) return 'Transition no longer exists.';
  const draft = { ...machine, transitions: machine.transitions.filter((_, i) => i !== index) };
  // connect synchronizes state metadata; the original graph is unchanged on error.
  const error = connect(draft, edge.from, edge.to, read, write, move);
  if (!error) { machine.transitions = draft.transitions; sync(machine); }
  return error;
}
export function diagnostics(machine: TuringMachineModel): GraphDiagnostic[] {
  const issues: GraphDiagnostic[] = [];
  if (machine.states.filter(s => s.operation === 'START').length !== 1) issues.push({ message: 'Exactly one START is required.' });
  const reads = new Map<number, Set<string>>();
  for (const edge of machine.transitions) {
    const error = edgeIssue(machine, edge);
    if (error) { issues.push({ message: error, target: { kind: 'edge', from: edge.from, to: edge.to } }); continue; }
    const read = parseInstruction(edge.symbol)!.read;
    const seen = reads.get(edge.from) ?? new Set<string>();
    if (seen.has(read)) issues.push({ message: 'Multiple exits reading ' + read + '.', target: { kind: 'state', id: edge.from } });
    seen.add(read); reads.set(edge.from, seen);
  }
  return issues;
}

export interface Configuration { state: number; head: number; tape: string[]; action: string }
export interface TuringResult { status: 'accepted' | 'rejected' | 'crashed' | 'loop' | 'unknown' | 'invalid'; message: string; path: Configuration[] }
const MAX_STEPS = 12000, MAX_CELLS = 512, MAX_INPUT = 128;
export function simulate(machine: TuringMachineModel, input: string, excluded: readonly string[] = []): TuringResult {
  const path: Configuration[] = [];
  const finish = (status: TuringResult['status'], message: string): TuringResult => ({ status, message, path });
  if (diagnostics(machine).length) return finish('invalid', 'Check the graph before testing.');
  let tape = Array.from(normalizeInput(input));
  if (tape.length > MAX_INPUT) return finish('unknown', 'Input exceeds 128 symbols.');
  const outside = tape.find(s => !machine.alphabet.includes(s) || excluded.includes(s));
  if (outside !== undefined) return finish('rejected', 'Outside input alphabet: ' + outside);
  const states = new Map(machine.states.map(s => [s.id, s]));
  const exits = new Map<number, Map<string, { to: number; instruction: Instruction }>>();
  for (const t of machine.transitions) {
    const instruction = parseInstruction(t.symbol)!;
    const edges = exits.get(t.from) ?? new Map();
    edges.set(instruction.read, { to: t.to, instruction }); exits.set(t.from, edges);
  }
  let state = machine.states.find(s => s.operation === 'START')!.id, head = 0, action = 'Initial tape';
  const seen = new Set<string>();
  for (let step = 0; step <= MAX_STEPS; step++) {
    path.push({ state, head, tape, action });
    const node = states.get(state)!;
    if (node.operation === 'ACCEPT') return finish('accepted', 'Accepted');
    if (node.operation === 'REJECT') return finish('rejected', 'Reached REJECT.');
    // Canonical tape: implicit blanks beyond the last nonblank cell.
    const key = JSON.stringify([state, head, tape]);
    if (seen.has(key)) return finish('loop', 'Repeated configuration — machine loops.');
    seen.add(key);
    const read = tape[head] ?? BLANK;
    const edge = exits.get(state)?.get(read);
    if (!edge) return finish('crashed', 'Crashed — no exit reading ' + read + ' at ' + stateName(node) + '.');
    if (step === MAX_STEPS) return finish('unknown', 'Step limit reached; result undetermined.');
    const { instruction, to } = edge;
    const nextHead = head + (instruction.move === 'L' ? -1 : 1);
    if (nextHead >= MAX_CELLS) return finish('unknown', 'Tape limit reached; result undetermined.');
    if (instruction.write !== read) {
      tape = tape.slice();
      while (tape.length <= head) tape.push(BLANK);
      tape[head] = instruction.write;
      while (tape.at(-1) === BLANK) tape.pop();
    }
    action = 'Read ' + read + ', write ' + instruction.write + ', move ' + instruction.move;
    if (nextHead < 0) {
      path.push({ state, head, tape, action: action + ' — left boundary crash' });
      return finish('crashed', 'Crashed — moved left from cell 0.');
    }
    head = nextHead; state = to;
  }
  return finish('unknown', 'Step limit reached; result undetermined.');
}
