import { START, isNull, showWord, type Grammar } from './model.ts';

export const MAX_WORD = 64;
const MAX_ITEMS = 40000;
const MAX_OPERATIONS = 600000;
const MAX_STEPS = 300;
export interface Tree { symbol: string; children: readonly Tree[] | null; rowId?: number }
interface Rule { lhs: string; rhs: readonly string[]; rowId?: number }
interface Item { rule: number; dot: number; origin: number; children: readonly Tree[] }
interface ChartColumn { items: Item[]; keys: Set<string>; waiting: Map<string, Item[]>; nulls: Map<string, Tree> }
export interface DerivationStep { form: string; production: string; rowId?: number }
export interface Membership {
  status: 'accepted' | 'rejected' | 'unknown' | 'invalid';
  message: string;
  steps: DerivationStep[];
  truncated: boolean;
}
export interface Derivation { tree: Tree; steps: DerivationStep[]; truncated: boolean }
export interface DerivationSearch extends Membership { derivations: Derivation[]; exhaustive: boolean }


function derivation(tree: Tree): { steps: DerivationStep[]; truncated: boolean } {
  const frontier: Tree[] = [tree];
  const steps: DerivationStep[] = [{ form: START, production: '' }];
  for (let i = 0; i < MAX_STEPS; i++) {
    const index = frontier.findIndex(node => node.children !== null);
    if (index < 0) return { steps, truncated: false };
    const node = frontier[index];
    const children = node.children ?? [];
    if (frontier.length - 1 + children.length > 1024) break;
    frontier.splice(index, 1, ...children);
    steps.push({ form: showWord(frontier.map(n => n.symbol)), production: node.symbol + ' → ' + showWord(children.map(n => n.symbol)), rowId: node.rowId });
  }
  return { steps, truncated: frontier.some(node => node.children !== null) };
}

// Earley recognition with one finite parse witness per item. Prediction,
// scanning and completion support arbitrary CFGs, including nullable cycles,
// unit productions and left recursion; identical items are never revisited.
function recognize(grammar: Grammar, input: string): Membership & { tree?: Tree } {
  const word = Array.from(isNull(input) ? '' : input);
  const finish = (status: Membership['status'], message: string): Membership => ({ status, message, steps: [], truncated: false });
  if (word.length > MAX_WORD) return finish('unknown', 'This editor tests words of at most 64 symbols.');
  const unknown = word.find(symbol => !grammar.terminals.includes(symbol));
  if (unknown !== undefined) return finish('invalid', 'Outside the terminal alphabet: ' + unknown);
  const rules: Rule[] = [{ lhs: '', rhs: [START] }, ...grammar.productions];
  const byLhs = new Map<string, number[]>();
  rules.forEach((rule, index) => {
    const list = byLhs.get(rule.lhs) ?? [];
    list.push(index); byLhs.set(rule.lhs, list);
  });
  const nonterminals = new Set(grammar.nonterminals);
  const chart: ChartColumn[] = Array.from({ length: word.length + 1 }, () => ({
    items: [], keys: new Set<string>(), waiting: new Map<string, Item[]>(), nulls: new Map<string, Tree>()
  }));
  let total = 0, operations = 0, limited = false;
  function add(column: number, item: Item): void {
    if (++operations > MAX_OPERATIONS) { limited = true; return; }
    const cell = chart[column];
    const key = item.rule + ':' + item.dot + ':' + item.origin;
    if (cell.keys.has(key)) return;
    if (total >= MAX_ITEMS) { limited = true; return; }
    total++;
    cell.keys.add(key);
    cell.items.push(item);
    const expected = rules[item.rule].rhs[item.dot];
    if (nonterminals.has(expected)) {
      const waiting = cell.waiting.get(expected) ?? [];
      waiting.push(item); cell.waiting.set(expected, waiting);
    }
  }
  function advance(column: number, item: Item, tree: Tree): void {
    add(column, { ...item, dot: item.dot + 1, children: [...item.children, tree] });
  }
  add(0, { rule: 0, dot: 0, origin: 0, children: [] });
  for (let position = 0; position < chart.length && !limited; position++) {
    const cell = chart[position];
    for (let index = 0; index < cell.items.length && !limited; index++) {
      const item = cell.items[index];
      const rule = rules[item.rule];
      if (item.dot === rule.rhs.length) {
        if (item.rule === 0 && position === word.length) {
          const witness = derivation(item.children[0]);
          return { status: 'accepted', message: 'Accepted', tree: item.children[0], ...witness };
        }
        const tree: Tree = { symbol: rule.lhs, children: item.children, rowId: rule.rowId };
        if (position === item.origin && !cell.nulls.has(rule.lhs)) cell.nulls.set(rule.lhs, tree);
        const waiting = chart[item.origin].waiting.get(rule.lhs) ?? [];
        for (const parent of waiting) { advance(position, parent, tree); if (limited) break; }
      } else {
        const expected = rule.rhs[item.dot];
        if (nonterminals.has(expected)) {
          for (const ruleIndex of byLhs.get(expected) ?? []) {
            add(position, { rule: ruleIndex, dot: 0, origin: position, children: [] });
            if (limited) break;
          }
          // A nullable completion may have been processed before this parent.
          const nullable = cell.nulls.get(expected);
          if (nullable) advance(position, item, nullable);
        } else if (word[position] === expected) {
          advance(position + 1, item, { symbol: expected, children: null });
        }
      }
    }
  }
  return limited ? finish('unknown', 'Search limit reached; membership was not determined.') : finish('rejected', 'Rejected — no derivation exists.');
}

// Recognition remains independent of the bounded witness enumeration below.
// Leftmost expansion uniquely identifies parse trees; do not merge equal
// sentential forms, because distinct production histories can reach them.
const MAX_WITNESSES = 12;
const MAX_SEARCH = 12000;
const MAX_EXPANSIONS = 80000;
const MAX_DEPTH = 160;
interface SearchNode { form: string[]; previous: number; rule: number; depth: number }

function replay(grammar: Grammar, history: number[]): Tree {
  interface MutableTree { symbol: string; children: MutableTree[] | null; rowId?: number }
  const root: MutableTree = { symbol: START, children: null };
  const frontier = [root];
  const variables = new Set(grammar.nonterminals);
  for (const index of history) {
    const p = grammar.productions[index];
    const at = frontier.findIndex(node => variables.has(node.symbol));
    const node = frontier[at];
    node.rowId = p.rowId;
    node.children = p.rhs.map(symbol => ({ symbol, children: null }));
    frontier.splice(at, 1, ...node.children);
  }
  return root;
}
export function membership(grammar: Grammar, input: string): DerivationSearch {
  const recognized = recognize(grammar, input);
  if (!recognized.tree) return { ...recognized, derivations: [], exhaustive: recognized.status === 'rejected' };
  const word = Array.from(isNull(input) ? '' : input);
  const vars = new Set(grammar.nonterminals);
  const min = new Map<string, number>(grammar.nonterminals.map(s => [s, Infinity]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of grammar.productions) {
      const length = p.rhs.reduce((sum, s) => sum + (vars.has(s) ? min.get(s)! : 1), 0);
      if (length < min.get(p.lhs)!) { min.set(p.lhs, length); changed = true; }
    }
  }
  const byLhs = new Map<string, number[]>();
  grammar.productions.forEach((p, i) => {
    const list = byLhs.get(p.lhs) ?? []; list.push(i); byLhs.set(p.lhs, list);
  });
  function possible(form: string[]): boolean {
    if (form.reduce((n, s) => n + (vars.has(s) ? min.get(s)! : 1), 0) > word.length) return false;
    let first = 0;
    while (first < form.length && !vars.has(form[first])) {
      if (form[first] !== word[first]) return false;
      first++;
    }
    if (first === form.length) return first === word.length;
    for (let i = form.length - 1, j = word.length - 1; i >= first && !vars.has(form[i]); i--, j--) {
      if (form[i] !== word[j]) return false;
    }
    return true;
  }
  const witnesses: Derivation[] = [];
  const seen = new Set<string>();
  function add(tree: Tree): void {
    const witness = derivation(tree);
    // A truncated witness cannot safely be identified by its visible steps.
    if (witness.truncated && witnesses.length) return;
    const key = JSON.stringify(witness.steps.map(s => [s.form, s.production]));
    if (seen.has(key)) return;
    seen.add(key); witnesses.push({ tree, ...witness });
  }
  add(recognized.tree);
  const queue: SearchNode[] = [{ form: [START], previous: -1, rule: -1, depth: 0 }];
  let exhaustive = !recognized.truncated, work = 0;
  for (let i = 0; i < queue.length; i++) {
    if (witnesses.length >= MAX_WITNESSES || work >= MAX_EXPANSIONS) { exhaustive = false; break; }
    const node = queue[i];
    const at = node.form.findIndex(s => vars.has(s));
    if (at < 0) {
      if (node.form.join('') === word.join('')) {
        const history: number[] = [];
        for (let cursor = i; queue[cursor].previous !== -1; cursor = queue[cursor].previous) history.push(queue[cursor].rule);
        add(replay(grammar, history.reverse()));
      }
      continue;
    }
    if (node.depth >= MAX_DEPTH) { exhaustive = false; continue; }
    for (const rule of byLhs.get(node.form[at]) ?? []) {
      if (++work > MAX_EXPANSIONS) { exhaustive = false; break; }
      const form = [...node.form.slice(0, at), ...grammar.productions[rule].rhs, ...node.form.slice(at + 1)];
      if (!possible(form)) continue;
      if (form.length > 256 || queue.length >= MAX_SEARCH) { exhaustive = false; continue; }
      queue.push({ form, previous: i, rule, depth: node.depth + 1 });
    }
  }
  return { ...recognized, derivations: witnesses, exhaustive };
}
