export const NULL_WORD = 'Λ';
export const START = 'S';
export const MAX_ROWS = 64;
export const MAX_RHS = 64;
export const MAX_ALTERNATIVES = 128;
export interface ProductionRow { id: number; lhs: string; rhs: string }
export interface Production { lhs: string; rhs: string[]; rowId: number }
export interface Grammar { terminals: string[]; nonterminals: string[]; productions: Production[] }
export interface GrammarIssue { message: string; rowId?: number }
export interface GrammarValidation { grammar: Grammar | null; issues: GrammarIssue[]; terminals: string[]; nonterminals: string[] }

export const isNull = (text: string): boolean => text === NULL_WORD || text === 'ʌ' || text === 'λ' || text === 'ε';
export const showWord = (symbols: readonly string[]): string => symbols.join('') || NULL_WORD;

const isNonterminal = (s: string): boolean => !isNull(s) && /^\p{Lu}$/u.test(s);
const isTerminal = (s: string): boolean => !isNull(s) && !isNonterminal(s) && /^[\p{L}\p{N}]$/u.test(s);

export function validate(rows: readonly ProductionRow[]): GrammarValidation {
  const issues: GrammarIssue[] = [];
  const terminals = new Set<string>();
  const nonterminals = new Set<string>([START]);
  const productions: Production[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const lhs = row.lhs.trim();
    if (!isNonterminal(lhs)) {
      issues.push({ rowId: row.id, message: 'Left side must be exactly one uppercase nonterminal.' });
      continue;
    }
    nonterminals.add(lhs);
    const alternatives = row.rhs.split(/[,|]/u).map(value => value.replace(/\s/gu, ''));
    for (const alternative of alternatives) {
      if (!alternative) { issues.push({ rowId: row.id, message: 'Enter an alternative or Λ for the empty word.' }); continue; }
      const rhs = isNull(alternative) ? [] : Array.from(alternative);
      if (rhs.length > MAX_RHS) { issues.push({ rowId: row.id, message: 'Each alternative may contain at most 64 symbols.' }); continue; }
      const invalid = rhs.find(s => !isTerminal(s) && !isNonterminal(s));
      if (invalid !== undefined) { issues.push({ rowId: row.id, message: 'Invalid symbol: ' + invalid + '. Use Λ only as a complete alternative.' }); continue; }
      for (const s of rhs) (isNonterminal(s) ? nonterminals : terminals).add(s);
      const key = JSON.stringify([lhs, rhs]);
      if (!seen.has(key)) { seen.add(key); productions.push({ lhs, rhs, rowId: row.id }); }
    }
  }
  if (!productions.some(p => p.lhs === START)) issues.push({ message: 'At least one production must have S on the left.' });
  if (productions.length > MAX_ALTERNATIVES) issues.push({ message: 'Use at most 128 distinct production alternatives.' });
  if (terminals.size > 32 || nonterminals.size > 32) issues.push({ message: 'Use at most 32 terminal and 32 nonterminal symbols.' });
  const inferred = { terminals: [...terminals].sort(), nonterminals: [...nonterminals].sort((a, b) => a === b ? 0 : a === START ? -1 : b === START ? 1 : a.localeCompare(b)) };
  return { ...inferred, grammar: issues.length ? null : { ...inferred, productions }, issues };
}

export function summarize(grammar: Grammar) {
  const nonterminals = new Set(grammar.nonterminals);
  const nullable = new Set<string>(), productive = new Set<string>(), reachable = new Set<string>([START]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of grammar.productions) {
      if (!nullable.has(p.lhs) && p.rhs.every(s => nullable.has(s))) { nullable.add(p.lhs); changed = true; }
      if (!productive.has(p.lhs) && p.rhs.every(s => !nonterminals.has(s) || productive.has(s))) { productive.add(p.lhs); changed = true; }
      if (reachable.has(p.lhs)) for (const s of p.rhs) if (nonterminals.has(s) && !reachable.has(s)) { reachable.add(s); changed = true; }
    }
  }
  return {
    nullable: grammar.nonterminals.filter(s => nullable.has(s)),
    unproductive: grammar.nonterminals.filter(s => !productive.has(s)),
    unreachable: grammar.nonterminals.filter(s => !reachable.has(s)),
    empty: !productive.has(START)
  };
}
