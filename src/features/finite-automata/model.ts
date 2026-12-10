import { GRID, WIDTH, HEIGHT, addState, freePosition, type GraphMachine, type GraphRules, type Point, type GraphTrace } from '../../components/graph/model.ts';
export function exampleMachine(): GraphMachine {
  return {
    alphabet: ['a', 'b'], starts: [0], nextId: 2,
    states: [{ id: 0, name: 'q0', x: 600, y: 480, final: false },
      { id: 1, name: 'q1', x: 840, y: 480, final: true }],
    transitions: [
      { from: 0, to: 1, symbol: 'a' }, { from: 0, to: 0, symbol: 'b' },
      { from: 1, to: 1, symbol: 'a' }, { from: 1, to: 0, symbol: 'b' }
    ]
  };
}
export function targetFor(machine: GraphMachine, from: number, symbol: string): number | null {
  return machine.transitions.find(t => t.from === from && t.symbol === symbol)?.to ?? null;
}
export function setTransition(machine: GraphMachine, from: number, symbol: string, to: number | null): void {
  if (!machine.alphabet.includes(symbol) || !machine.states.some(s => s.id === from)
      || (to !== null && !machine.states.some(s => s.id === to))) return;
  machine.transitions = machine.transitions.filter(t => t.from !== from || t.symbol !== symbol);
  if (to !== null) machine.transitions.push({ from, to, symbol });
}
export function missingTransitions(machine: GraphMachine): { from: number; symbol: string }[] {
  return machine.states.flatMap(s => machine.alphabet
    .filter(symbol => targetFor(machine, s.id, symbol) === null).map(symbol => ({ from: s.id, symbol })));
}
export function issues(machine: GraphMachine): string[] {
  const result: string[] = [];
  if (!machine.states.length) result.push('Add at least one state.');
  if (machine.starts.length !== 1 || !machine.states.some(s => s.id === machine.starts[0])) result.push('Exactly one start state is required.');
  const seen = new Set<string>();
  for (const edge of machine.transitions) {
    const key = JSON.stringify([edge.from, edge.symbol]);
    if (!machine.alphabet.includes(edge.symbol) || !machine.states.some(s => s.id === edge.from) ||
        !machine.states.some(s => s.id === edge.to) || seen.has(key)) {
      result.push('Invalid or nondeterministic transition.');
      break;
    }
    seen.add(key);
  }
  const missing = missingTransitions(machine);
  if (missing.length) result.push(missing.length + ' missing state/symbol transition(s).');
  return result;
}
export function completeWithSink(machine: GraphMachine): boolean {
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
export function trace(machine: GraphMachine, input: string): GraphTrace {
  const symbols = Array.from(input === 'Λ' || input === 'ʌ' ? '' : input);
  const invalid = symbols.find(s => !machine.alphabet.includes(s));
  if (invalid !== undefined) return { error: 'Outside alphabet: ' + invalid, states: [], symbols, accepted: false };
  if (issues(machine).length || machine.starts.length !== 1) {
    return { error: 'Complete the automaton before testing.', states: [], symbols, accepted: false };
  }
  let current = machine.starts[0];
  const states = [current];
  for (const symbol of symbols) {
    const next = targetFor(machine, current, symbol);
    if (next === null) return { error: 'Missing transition.', states, symbols, accepted: false };
    current = next;
    states.push(current);
  }
  return { error: '', states, symbols, accepted: machine.states.some(s => s.id === current && s.final) };
}
export const faRules: GraphRules = {
  kind: 'fa', title: 'Finite automaton', example: exampleMachine, issues, trace,
  connect(machine, from, to, symbol) {
    if (!machine.alphabet.includes(symbol)) return 'Choose one alphabet symbol.';
    if (targetFor(machine, from, symbol) !== null) return 'That source already has a transition for ' + symbol + '. Edit its destination in Properties.';
    setTransition(machine, from, symbol, to);
    return '';
  }
};
