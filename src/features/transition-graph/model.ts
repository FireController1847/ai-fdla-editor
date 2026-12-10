import { emptyGraph, normalizeWord, type GraphMachine, type GraphRules, type GraphTrace } from '../../components/graph/model.ts';

export function exampleGraph(): GraphMachine {
  return {
    ...emptyGraph(), starts: [0], nextId: 3,
    states: [
      { id: 0, name: 'q0', x: 480, y: 480, final: false },
      { id: 1, name: 'q1', x: 720, y: 480, final: false },
      { id: 2, name: 'q2', x: 960, y: 480, final: true }
    ],
    transitions: [
      { from: 0, to: 0, symbol: 'a' },
      { from: 0, to: 0, symbol: 'b' },
      { from: 0, to: 1, symbol: '' },
      { from: 1, to: 2, symbol: 'ab' }
    ]
  };
}
export function issues(machine: GraphMachine): string[] {
  const result: string[] = [];
  if (!machine.states.length) result.push('Add at least one state.');
  if (!machine.starts.some(id => machine.states.some(s => s.id === id))) result.push('At least one start state is required.');
  if (machine.transitions.some(t => Array.from(t.symbol).some(s => !machine.alphabet.includes(s)))) {
    result.push('Every transition label must be a word over the alphabet or Λ.');
  }
  return result;
}
export function connect(machine: GraphMachine, from: number, to: number, input: string): string {
  const symbol = normalizeWord(input);
  if (!machine.states.some(s => s.id === from) || !machine.states.some(s => s.id === to)) return 'Select existing states.';
  if (Array.from(symbol).length > 64) return 'Labels may contain at most 64 symbols.';
  if (Array.from(symbol).some(s => !machine.alphabet.includes(s))) return 'Use a word over the alphabet or Λ.';
  if (machine.transitions.some(t => t.from === from && t.to === to && t.symbol === symbol)) return 'That transition already exists.';
  machine.transitions.push({ from, to, symbol });
  return '';
}

// Membership is reachability in the finite configuration graph (state, input offset).
// Null cycles terminate because configurations are visited once. Store predecessors
// to reconstruct a shortest accepting path in number of edges, if one exists.
export function trace(machine: GraphMachine, input: string): GraphTrace {
  const word = Array.from(normalizeWord(input));
  const invalid = word.find(s => !machine.alphabet.includes(s));
  const fail = (error: string): GraphTrace => ({ error, states: [], symbols: [], accepted: false });
  if (invalid !== undefined) return fail('Outside alphabet: ' + invalid);
  if (issues(machine).length) return fail('Complete the graph before testing.');
  interface Configuration { id: number; offset: number; previous: number; label: string }
  const queue: Configuration[] = [];
  const visited = new Set<string>();
  const finals = new Set(machine.states.filter(s => s.final).map(s => s.id));
  const outgoing = new Map<number, { to: number; label: string; symbols: string[] }[]>();
  for (const edge of machine.transitions) {
    const list = outgoing.get(edge.from) ?? [];
    list.push({ to: edge.to, label: edge.symbol, symbols: Array.from(edge.symbol) });
    outgoing.set(edge.from, list);
  }
  function enqueue(id: number, offset: number, previous: number, label: string): void {
    const key = id + ':' + offset;
    if (visited.has(key)) return;
    visited.add(key);
    queue.push({ id, offset, previous, label });
  }
  for (const start of machine.starts) enqueue(start, 0, -1, '');
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    if (current.offset === word.length && finals.has(current.id)) {
      const states: number[] = [];
      const symbols: string[] = [];
      for (let at = i; at !== -1; at = queue[at].previous) {
        states.push(queue[at].id);
        if (queue[at].previous !== -1) symbols.push(queue[at].label);
      }
      return { error: '', states: states.reverse(), symbols: symbols.reverse(), accepted: true };
    }
    for (const edge of outgoing.get(current.id) ?? []) {
      if (current.offset + edge.symbols.length > word.length) continue;
      if (edge.symbols.every((symbol, j) => word[current.offset + j] === symbol)) {
        enqueue(edge.to, current.offset + edge.symbols.length, i, edge.label);
      }
    }
  }
  return fail('');
}

export const tgRules: GraphRules = {
  kind: 'tg', title: 'Transition graph', example: exampleGraph, issues, connect, trace
};
