export const GRID = 24;
export const WIDTH = 1440;
export const HEIGHT = 960;
export const RADIUS = 32;
export interface Point { x: number; y: number }
export interface State extends Point { id: number; name: string; final: boolean }
export interface Transition { from: number; to: number; symbol: string }
export interface GraphMachine {
  alphabet: string[];
  states: State[];
  starts: number[];
  transitions: Transition[];
  nextId: number;
}
export const MAX_ALPHABET = 16;
export function isAlphabetSymbol(symbol: string): boolean {
  return /^[\p{L}\p{N}]$/u.test(symbol) && symbol !== 'Λ' && symbol !== 'ʌ';
}
export function inferAlphabet(transitions: readonly Transition[]): string[] {
  return [...new Set(transitions.flatMap(t => Array.from(t.symbol)))].sort();
}
export function labelIssue(kind: GraphRules['kind'], symbol: string): string {
  const symbols = Array.from(symbol);
  if (kind === 'fa' && symbols.length !== 1) return 'Enter exactly one letter or digit.';
  if (symbols.length > 64) return 'Labels may contain at most 64 symbols.';
  if (symbols.some(s => !isAlphabetSymbol(s))) return kind === 'fa' ? 'Use one letter or digit; null transitions are not allowed.' : 'Use letters or digits, or Λ for the null word.';
  return '';
}
export function replaceTransitions(machine: GraphMachine, transitions: Transition[]): void {
  // Alphabet is a derived snapshot, retained for compatibility with graph JSON v1.
  machine.transitions = transitions;
  machine.alphabet = inferAlphabet(transitions);
}
export function alphabetIssue(transitions: readonly Transition[]): string {
  return inferAlphabet(transitions).length > MAX_ALPHABET ? 'Use at most 16 distinct alphabet symbols.' : '';
}
export function snap(point: Point): Point {
  return {
    x: Math.min(WIDTH - 96, Math.max(96, Math.round(point.x / GRID) * GRID)),
    y: Math.min(HEIGHT - 96, Math.max(96, Math.round(point.y / GRID) * GRID))
  };
}
export function freePosition(machine: GraphMachine, point: Point, except?: number): boolean {
  return machine.states.every(s => s.id === except || Math.hypot(s.x - point.x, s.y - point.y) >= GRID * 4);
}
export function addState(machine: GraphMachine, point: Point, final = false): State | null {
  const pos = snap(point);
  if (machine.states.length >= 64 || !freePosition(machine, pos)) return null;
  let id = machine.nextId++;
  while (machine.states.some(s => s.name === 'q' + id)) id = machine.nextId++;
  const state = { id, name: 'q' + id, ...pos, final };
  machine.states.push(state);
  if (!machine.starts.length) machine.starts = [id];
  return state;
}
export function removeState(machine: GraphMachine, id: number): void {
  machine.states = machine.states.filter(s => s.id !== id);
  replaceTransitions(machine, machine.transitions.filter(t => t.from !== id && t.to !== id));
  machine.starts = machine.starts.filter(start => start !== id);
  if (!machine.starts.length && machine.states.length) machine.starts = [machine.states[0].id];
}
/** Translate an example as a whole, retaining grid alignment and spacing. */
export function centerExample<T extends GraphMachine>(machine: T): T {
  if (!machine.states.length) return machine;
  const minX = Math.min(...machine.states.map(s => s.x)), maxX = Math.max(...machine.states.map(s => s.x));
  const minY = Math.min(...machine.states.map(s => s.y)), maxY = Math.max(...machine.states.map(s => s.y));
  const dx = Math.round((WIDTH - minX - maxX) / (2 * GRID)) * GRID;
  const dy = Math.round((HEIGHT - minY - maxY) / (2 * GRID)) * GRID;
  for (const s of machine.states) { s.x += dx; s.y += dy; }
  return machine;
}
export function emptyGraph(): GraphMachine {
  return { alphabet: [], states: [], starts: [], transitions: [], nextId: 0 };
}
export const displayLabel = (label: string): string => label || 'Λ';
export const normalizeWord = (word: string): string => ['Λ', 'ʌ'].includes(word) ? '' : word;
export interface GraphTrace { error: string; states: number[]; symbols: string[]; accepted: boolean }
export interface GraphRules {
  kind: 'fa' | 'tg';
  title: string;
  example(): GraphMachine;
  issues(machine: GraphMachine): string[];
  connect(machine: GraphMachine, from: number, to: number, label: string): string;
  trace(machine: GraphMachine, word: string): GraphTrace;
}
export function removeEdge(machine: GraphMachine, from: number, to: number, label?: string): void {
  replaceTransitions(machine, machine.transitions.filter(t => !(t.from === from && t.to === to && (label === undefined || t.symbol === label))));
}
export function toggleStart(machine: GraphMachine, id: number, multiple: boolean): void {
  if (!machine.states.some(s => s.id === id)) return;
  if (!multiple) machine.starts = [id];
  else if (!machine.starts.includes(id)) machine.starts.push(id);
  else if (machine.starts.length > 1) machine.starts = machine.starts.filter(start => start !== id);
}

export type GraphTarget = { kind: 'state'; id: number } | { kind: 'edge'; from: number; to: number };
export interface GraphDiagnostic { message: string; target?: GraphTarget }

// One source of truth for validation, test eligibility and canvas feedback.
// TGs deliberately do not inherit FA's totality or determinism constraints.
export function graphDiagnostics(machine: GraphMachine, kind: GraphRules['kind']): GraphDiagnostic[] {
  const result: GraphDiagnostic[] = [];
  const ids = new Set(machine.states.map(state => state.id));
  const starts = new Set(machine.starts);
  const alphabet = inferAlphabet(machine.transitions);
  if (kind === 'fa' && ids.size && !alphabet.length) result.push({ message: 'Add a transition to establish the input alphabet.' });
  if (alphabet.length > MAX_ALPHABET) result.push({ message: 'Use at most 16 distinct alphabet symbols.' });
  if (!ids.size) result.push({ message: 'Add at least one state.' });
  if ((kind === 'fa' ? starts.size !== 1 : starts.size < 1) ||
      machine.starts.length !== starts.size || machine.starts.some(id => !ids.has(id))) {
    result.push({ message: kind === 'fa' ? 'Exactly one start state is required.' : 'At least one valid start state is required.' });
  }
  const outgoing = new Map<number, Map<string, number>>();
  const edges = new Map<string, { from: number; to: number; errors: string[] }>();
  for (const t of machine.transitions) {
    const counts = outgoing.get(t.from) ?? new Map<string, number>();
    counts.set(t.symbol, (counts.get(t.symbol) ?? 0) + 1);
    outgoing.set(t.from, counts);
    const key = JSON.stringify([t.from, t.to]);
    const entry = edges.get(key) ?? { from: t.from, to: t.to, errors: [] };
    const errors = entry.errors;
    if (!ids.has(t.from) || !ids.has(t.to)) errors.push('Connection has a missing endpoint.');
    if (labelIssue(kind, t.symbol)) {
      errors.push('Invalid label: ' + displayLabel(t.symbol) + '.');
    }
    edges.set(key, entry);
  }
  if (kind === 'fa') {
    for (const state of machine.states) {
      const counts = outgoing.get(state.id);
      const missing = alphabet.filter(s => !counts?.has(s));
      const repeated = alphabet.filter(s => (counts?.get(s) ?? 0) > 1);
      if (missing.length) result.push({ message: state.name + ' is missing: ' + missing.join(', ') + '.', target: { kind: 'state', id: state.id } });
      if (repeated.length) result.push({ message: state.name + ' has multiple destinations for: ' + repeated.join(', ') + '.', target: { kind: 'state', id: state.id } });
    }
    for (const t of machine.transitions) {
      if ((outgoing.get(t.from)?.get(t.symbol) ?? 0) > 1) {
        edges.get(JSON.stringify([t.from, t.to]))?.errors.push('Multiple transitions for ' + displayLabel(t.symbol) + '.');
      }
    }
  }
  for (const { from, to, errors } of edges.values()) {
    if (errors.length) result.push({ message: [...new Set(errors)].join(' '), target: { kind: 'edge', from, to } });
  }
  return result;
}

export function replaceLabel(machine: GraphMachine, rules: GraphRules, edge: Transition, input: string): string {
  const next = rules.kind === 'tg' ? normalizeWord(input) : input;
  if (next === edge.symbol) return '';
  if (!machine.transitions.some(t => t.from === edge.from && t.to === edge.to && t.symbol === edge.symbol)) return 'Transition no longer exists.';
  // Validate against a draft, preserving the original if the new label conflicts.
  const draft: GraphMachine = { ...machine };
  replaceTransitions(draft, machine.transitions.filter(t =>
    !(t.from === edge.from && t.to === edge.to && t.symbol === edge.symbol)));
  const error = rules.connect(draft, edge.from, edge.to, next);
  if (!error) replaceTransitions(machine, draft.transitions);
  return error;
}
