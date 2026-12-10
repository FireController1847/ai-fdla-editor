import type { Expression } from './expression.ts';

interface Edge { to: number; symbol: string | null }
interface Fragment { start: number; end: number }
export interface Machine { edges: Edge[][]; start: number; end: number }

// Thompson construction: an internal epsilon-NFA, not JavaScript RegExp.
export function compileExpression(expression: Expression): Machine {
  const edges: Edge[][] = [];
  const state = (): number => edges.push([]) - 1;
  const link = (from: number, to: number, symbol: string | null = null): void => {
    edges[from].push({ to, symbol });
  };
  function build(node: Expression): Fragment {
    if (node.kind === 'group') return build(node.child);
    const start = state();
    const end = state();
    switch (node.kind) {
      case 'literal': link(start, end, node.symbol); break;
      case 'empty': link(start, end); break;
      case 'union':
        for (const child of node.children) {
          const fragment = build(child);
          link(start, fragment.start);
          link(fragment.end, end);
        }
        break;
      case 'concat': {
        let previous = start;
        for (const child of node.children) {
          const fragment = build(child);
          link(previous, fragment.start);
          previous = fragment.end;
        }
        link(previous, end);
        break;
      }
      case 'star': case 'positive': {
        const fragment = build(node.child);
        link(start, fragment.start);
        link(fragment.end, fragment.start);
        link(fragment.end, end);
        if (node.kind === 'star') link(start, end);
        break;
      }
    }
    return { start, end };
  }
  return { edges, ...build(expression) };
}

function closure(machine: Machine, initial: Iterable<number>): Set<number> {
  const result = new Set(initial);
  const pending = [...result];
  while (pending.length) {
    const current = pending.pop()!;
    for (const edge of machine.edges[current]) {
      if (edge.symbol === null && !result.has(edge.to)) {
        result.add(edge.to);
        pending.push(edge.to);
      }
    }
  }
  return result;
}

function advance(machine: Machine, active: ReadonlySet<number>, symbol: string): Set<number> {
  const targets = new Set<number>();
  for (const current of active) {
    for (const edge of machine.edges[current]) {
      if (edge.symbol === symbol) targets.add(edge.to);
    }
  }
  return closure(machine, targets);
}

export function accepts(machine: Machine, word: string): boolean {
  let active = closure(machine, [machine.start]);
  for (const symbol of word) {
    active = advance(machine, active, symbol);
    if (!active.size) return false;
  }
  return active.has(machine.end);
}

export interface Enumeration { words: string[]; truncated: boolean }

// Breadth-first enumeration, bounded independently of the language size.
export function enumerate(machine: Machine, alphabet: readonly string[], maxLength: number): Enumeration {
  const words: string[] = [];
  const queue = [{ word: '', length: 0, active: closure(machine, [machine.start]) }];
  const maxCandidates = 4096;
  const maxResults = 200;
  let truncated = false;
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    if (current.active.has(machine.end)) {
      if (words.length === maxResults) return { words, truncated: true };
      words.push(current.word);
    }
    if (current.length >= maxLength) continue;
    for (const symbol of alphabet) {
      const active = advance(machine, current.active, symbol);
      if (!active.size) continue;
      if (queue.length >= maxCandidates) {
        truncated = true;
        break;
      }
      queue.push({ word: current.word + symbol, length: current.length + 1, active });
    }
  }
  return { words, truncated };
}
