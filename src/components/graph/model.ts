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
export function parseAlphabet(text: string): string[] {
  const symbols = Array.from(text.replace(/[\s,]/gu, ''));
  if (!symbols.length || symbols.length > 16) throw new Error('Enter 1–16 individual alphabet symbols.');
  if (symbols.some(s => !/^[\p{L}\p{N}]$/u.test(s) || s === 'Λ' || s === 'ʌ')) {
    throw new Error('Use letters or digits; the null-word marker and operators are not alphabet symbols.');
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
  machine.transitions = machine.transitions.filter(t => t.from !== id && t.to !== id);
  machine.starts = machine.starts.filter(start => start !== id);
  if (!machine.starts.length && machine.states.length) machine.starts = [machine.states[0].id];
}
export function emptyGraph(): GraphMachine {
  return { alphabet: ['a', 'b'], states: [], starts: [], transitions: [], nextId: 0 };
}
export const displayLabel = (label: string): string => label || 'Λ';
export const normalizeWord = (word: string): string => word === 'Λ' || word === 'ʌ' ? '' : word;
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
  machine.transitions = machine.transitions.filter(t => !(t.from === from && t.to === to && (label === undefined || t.symbol === label)));
}
export function toggleStart(machine: GraphMachine, id: number, multiple: boolean): void {
  if (!machine.states.some(s => s.id === id)) return;
  if (!multiple) machine.starts = [id];
  else if (!machine.starts.includes(id)) machine.starts.push(id);
  else if (machine.starts.length > 1) machine.starts = machine.starts.filter(start => start !== id);
}
