export const GRID = 24;
export const WIDTH = 1440;
export const HEIGHT = 960;
export const RADIUS = 32;
export interface Point { x: number; y: number }
export interface State extends Point { id: number; name: string; final: boolean }
export interface Transition { from: number; to: number; symbol: string }
export interface Automaton {
  alphabet: string[];
  states: State[];
  start: number | null;
  transitions: Transition[];
  nextId: number;
}
export function emptyMachine(): Automaton {
  return { alphabet: ['a', 'b'], states: [], start: null, transitions: [], nextId: 0 };
}
export function exampleMachine(): Automaton {
  return {
    alphabet: ['a', 'b'], start: 0, nextId: 2,
    states: [{ id: 0, name: 'q0', x: 144, y: 192, final: false },
      { id: 1, name: 'q1', x: 384, y: 192, final: true }],
    transitions: [
      { from: 0, to: 1, symbol: 'a' }, { from: 0, to: 0, symbol: 'b' },
      { from: 1, to: 1, symbol: 'a' }, { from: 1, to: 0, symbol: 'b' }
    ]
  };
}
export function parseAlphabet(text: string): string[] {
  const symbols = Array.from(text.replace(/[\s,]/gu, ''));
  if (!symbols.length || symbols.length > 16) throw new Error('Enter 1–16 individual alphabet symbols.');
  if (symbols.some(s => !/^[\p{L}\p{N}]$/u.test(s) || s === 'Λ' || s === 'ʌ')) {
    throw new Error('Use letters or digits; null transitions and operators are not allowed.');
  }
  if (new Set(symbols).size !== symbols.length) throw new Error('Alphabet symbols must be unique.');
  return symbols;
}
export function snap(point: Point): Point {
  return {
    x: Math.min(WIDTH - 96, Math.max(96, Math.round(point.x / GRID) * GRID)),
    y: Math.min(HEIGHT - 96, Math.max(96, Math.round(point.y / GRID) * GRID))
  };
}
export function freePosition(machine: Automaton, point: Point, except?: number): boolean {
  return machine.states.every(s => s.id === except || Math.hypot(s.x - point.x, s.y - point.y) >= GRID * 4);
}
export function addState(machine: Automaton, point: Point, final = false): State | null {
  const pos = snap(point);
  if (machine.states.length >= 64 || !freePosition(machine, pos)) return null;
  let id = machine.nextId++;
  while (machine.states.some(s => s.name === 'q' + id)) id = machine.nextId++;
  const state = { id, name: 'q' + id, ...pos, final };
  machine.states.push(state);
  if (machine.start === null) machine.start = id;
  return state;
}
export function removeState(machine: Automaton, id: number): void {
  machine.states = machine.states.filter(s => s.id !== id);
  machine.transitions = machine.transitions.filter(t => t.from !== id && t.to !== id);
  if (machine.start === id) machine.start = machine.states[0]?.id ?? null;
}
export function targetFor(machine: Automaton, from: number, symbol: string): number | null {
  return machine.transitions.find(t => t.from === from && t.symbol === symbol)?.to ?? null;
}
export function setTransition(machine: Automaton, from: number, symbol: string, to: number | null): void {
  if (!machine.alphabet.includes(symbol) || !machine.states.some(s => s.id === from)
      || (to !== null && !machine.states.some(s => s.id === to))) return;
  machine.transitions = machine.transitions.filter(t => t.from !== from || t.symbol !== symbol);
  if (to !== null) machine.transitions.push({ from, to, symbol });
}
export function missingTransitions(machine: Automaton): { from: number; symbol: string }[] {
  return machine.states.flatMap(s => machine.alphabet
    .filter(symbol => targetFor(machine, s.id, symbol) === null).map(symbol => ({ from: s.id, symbol })));
}
export function issues(machine: Automaton): string[] {
  const result: string[] = [];
  if (!machine.states.length) result.push('Add at least one state.');
  if (!machine.states.some(s => s.id === machine.start)) result.push('Exactly one start state is required.');
  const missing = missingTransitions(machine);
  if (missing.length) result.push(missing.length + ' missing state/symbol transition(s).');
  return result;
}
export function completeWithSink(machine: Automaton): boolean {
  const missing = missingTransitions(machine);
  if (!missing.length) return true;
  let pos: Point | undefined;
  for (let y = 96; y <= HEIGHT - 96 && !pos; y += GRID * 4) {
    for (let x = 96; x <= WIDTH - 96; x += GRID * 4) {
      if (freePosition(machine, { x, y })) { pos = { x, y }; break; }
    }
  }
  if (!pos) return false;
  const sink = addState(machine, pos);
  if (!sink) return false;
  for (const item of missing) setTransition(machine, item.from, item.symbol, sink.id);
  for (const symbol of machine.alphabet) setTransition(machine, sink.id, symbol, sink.id);
  return true;
}
export interface Trace { error: string; states: number[]; symbols: string[]; accepted: boolean }
export function trace(machine: Automaton, input: string): Trace {
  const symbols = Array.from(input === 'Λ' || input === 'ʌ' ? '' : input);
  const invalid = symbols.find(s => !machine.alphabet.includes(s));
  if (invalid !== undefined) return { error: 'Outside alphabet: ' + invalid, states: [], symbols, accepted: false };
  if (issues(machine).length || machine.start === null) {
    return { error: 'Complete the automaton before testing.', states: [], symbols, accepted: false };
  }
  let current = machine.start;
  const states = [current];
  for (const symbol of symbols) {
    const next = targetFor(machine, current, symbol);
    if (next === null) return { error: 'Missing transition.', states, symbols, accepted: false };
    current = next;
    states.push(current);
  }
  return { error: '', states, symbols, accepted: machine.states.some(s => s.id === current && s.final) };
}
