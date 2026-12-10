export const NULL_WORD = 'Λ';
export const START = 'S';
export const MAX_ROWS = 64;
export const MAX_RHS = 64;
export const MAX_ALTERNATIVES = 128;
export interface ProductionRow { id: number; lhs: string; rhs: string }
export interface Production { lhs: string; rhs: string[]; rowId: number }
export interface Grammar { terminals: string[]; nonterminals: string[]; productions: Production[] }
export interface GrammarIssue { message: string; rowId?: number; field?: 'terminals' | 'nonterminals' }
export interface GrammarValidation { grammar: Grammar | null; issues: GrammarIssue[] }

export const isNull = (text: string): boolean => text === NULL_WORD || text === 'ʌ' || text === 'λ' || text === 'ε';
export const showWord = (symbols: readonly string[]): string => symbols.join('') || NULL_WORD;

function symbols(text: string, nonterminal: boolean): string[] {
  const values = Array.from(text.replace(/[\s,]/gu, ''));
  if (values.length > 32) throw new Error('Use at most 32 individual symbols.');
  if (nonterminal && !values.includes(START)) throw new Error('Include S, the start nonterminal.');
  if (values.some(s => isNull(s) || !(nonterminal ? /^\p{Lu}$/u : /^[\p{L}\p{N}]$/u).test(s))) {
    throw new Error(nonterminal ? 'Use uppercase letters for nonterminals.' : 'Use individual letters or digits for terminals; Λ is not a terminal.');
  }
  if (new Set(values).size !== values.length) throw new Error('Symbols must be unique.');
  return values;
}

export function validate(terminalsText: string, nonterminalsText: string, rows: readonly ProductionRow[]): GrammarValidation {
  const issues: GrammarIssue[] = [];
  let terminals: string[] = [], nonterminals: string[] = [];
  try { terminals = symbols(terminalsText, false); }
  catch (error) { issues.push({ field: 'terminals', message: (error as Error).message }); }
  try { nonterminals = symbols(nonterminalsText, true); }
  catch (error) { issues.push({ field: 'nonterminals', message: (error as Error).message }); }
  if (terminals.some(s => nonterminals.includes(s))) issues.push({ field: 'terminals', message: 'Terminals and nonterminals must be disjoint.' });
  if (issues.length) return { grammar: null, issues };
  const alphabet = new Set([...terminals, ...nonterminals]);
  const productions: Production[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const lhs = row.lhs.trim();
    if (!nonterminals.includes(lhs)) {
      issues.push({ rowId: row.id, message: 'Left side must be exactly one declared nonterminal.' });
      continue;
    }
    const alternatives = row.rhs.split(/[,|]/u).map(value => value.replace(/\s/gu, ''));
    for (const alternative of alternatives) {
      if (!alternative) { issues.push({ rowId: row.id, message: 'Enter an alternative or Λ for the empty word.' }); continue; }
      const rhs = isNull(alternative) ? [] : Array.from(alternative);
      if (rhs.length > MAX_RHS) { issues.push({ rowId: row.id, message: 'Each alternative may contain at most 64 symbols.' }); continue; }
      const unknown = rhs.find(s => !alphabet.has(s));
      if (unknown !== undefined) { issues.push({ rowId: row.id, message: 'Undeclared symbol: ' + unknown + '.' }); continue; }
      const key = JSON.stringify([lhs, rhs]);
      if (!seen.has(key)) { seen.add(key); productions.push({ lhs, rhs, rowId: row.id }); }
    }
  }
  if (!productions.some(p => p.lhs === START)) issues.push({ message: 'At least one production must have S on the left.' });
  if (productions.length > MAX_ALTERNATIVES) issues.push({ message: 'Use at most 128 distinct production alternatives.' });
  return { grammar: issues.length ? null : { terminals, nonterminals, productions }, issues };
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
