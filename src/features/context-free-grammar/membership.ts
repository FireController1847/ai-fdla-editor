import { START, isNull, showWord, type Grammar } from './model.ts';

export const MAX_WORD = 64;
const MAX_ITEMS = 40000;
const MAX_OPERATIONS = 600000;
const MAX_STEPS = 300;
interface Tree { symbol: string; children: readonly Tree[] | null; rowId?: number }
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
export function membership(grammar: Grammar, input: string): Membership {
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
          return { status: 'accepted', message: 'Accepted', ...witness };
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
