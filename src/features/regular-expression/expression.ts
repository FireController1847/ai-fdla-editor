// Course notation: binary +, implicit concatenation, *, grouping and Λ.
// Superscript ⁺ is positive closure, not the binary union operator.
export type Expression =
  | { kind: 'literal'; symbol: string; start: number; end: number }
  | { kind: 'empty'; start: number; end: number }
  | { kind: 'union' | 'concat'; children: Expression[]; start: number; end: number }
  | { kind: 'star' | 'positive' | 'group'; child: Expression; start: number; end: number };

export const EMPTY_WORD = 'Λ';
const nullSymbols = new Set([EMPTY_WORD, 'ʌ']);
const MAX_EXPRESSION_LENGTH = 512;

export function parseAlphabet(source: string): string[] {
  const symbols = Array.from(source.replace(/[\s,]/gu, ''));
  if (!symbols.length) throw new Error('Enter at least one alphabet symbol.');
  if (symbols.length > 16) throw new Error('Use at most 16 alphabet symbols in this workspace.');
  const seen = new Set<string>();
  for (const symbol of symbols) {
    if (!/^[\p{L}\p{N}]$/u.test(symbol) || nullSymbols.has(symbol)) {
      throw new Error('Alphabet symbols must be individual letters or digits, excluding the null-word symbol.');
    }
    if (seen.has(symbol)) throw new Error('Duplicate alphabet symbol: ' + symbol);
    seen.add(symbol);
  }
  return symbols;
}

// Infer literal symbols directly from the expression, excluding operators
// and the null word. A null-only expression has an empty alphabet.
export function inferAlphabet(source: string): string[] {
  const symbols = [...new Set(Array.from(source).filter(s => /^[\p{L}\p{N}]$/u.test(s) && !nullSymbols.has(s)))].sort();
  if (symbols.length > 16) throw new Error('Use at most 16 alphabet symbols in this workspace.');
  return symbols;
}

interface Token { value: string; start: number; end: number }

export function parseExpression(source: string, alphabet: readonly string[] = inferAlphabet(source)): Expression {
  if (source.length > MAX_EXPRESSION_LENGTH) throw new Error('Expression exceeds the 512-character workspace limit.');
  const tokens: Token[] = [];
  let offset = 0;
  for (const value of source) {
    const start = offset;
    offset += value.length;
    if (!/\s/u.test(value)) tokens.push({ value, start, end: offset });
  }
  const allowed = new Set(alphabet);
  let cursor = 0;
  const peek = (): Token | undefined => tokens[cursor];
  const fail = (message: string): never => {
    throw new Error(message + ' (position ' + ((peek()?.start ?? source.length) + 1) + ').');
  };
  function atom(): Expression {
    const token = peek();
    if (!token) return fail('Expected an alphabet symbol, Λ, or a group');
    cursor++;
    if (token.value === '(') {
      const child = union();
      const close = peek();
      if (close?.value !== ')') return fail('Expected a closing parenthesis');
      cursor++;
      return { kind: 'group', child, start: token.start, end: close.end };
    }
    if (nullSymbols.has(token.value)) return { kind: 'empty', start: token.start, end: token.end };
    if (allowed.has(token.value)) return { kind: 'literal', symbol: token.value, start: token.start, end: token.end };
    cursor--;
    return fail('Unexpected symbol "' + token.value + '"');
  }
  function repetition(): Expression {
    let node = atom();
    while (peek()?.value === '*' || peek()?.value === '⁺') {
      const token = tokens[cursor++];
      node = { kind: token.value === '*' ? 'star' : 'positive', child: node, start: node.start, end: token.end };
    }
    return node;
  }
  function concat(): Expression {
    const children = [repetition()];
    while (peek() && peek()?.value !== '+' && peek()?.value !== ')') children.push(repetition());
    if (children.length === 1) return children[0];
    return { kind: 'concat', children, start: children[0].start, end: children[children.length - 1].end };
  }
  function union(): Expression {
    const children = [concat()];
    while (peek()?.value === '+') {
      cursor++;
      children.push(concat());
    }
    if (children.length === 1) return children[0];
    return { kind: 'union', children, start: children[0].start, end: children[children.length - 1].end };
  }
  if (!tokens.length) return fail('Enter a regular expression; use Λ for the null word');
  const expression = union();
  if (peek()) return fail('Unexpected symbol "' + peek()?.value + '"');
  return expression;
}

export function expressionLabel(node: Expression): string {
  switch (node.kind) {
    case 'literal': return node.symbol;
    case 'empty': return 'Λ · Null word';
    case 'union': return '+ · Union';
    case 'concat': return 'Concatenation';
    case 'star': return '* · Kleene closure';
    case 'positive': return '⁺ · Positive closure';
    case 'group': return '( ) · Group';
  }
}

export function expressionChildren(node: Expression): Expression[] {
  switch (node.kind) {
    case 'union': case 'concat': return node.children;
    case 'star': case 'positive': case 'group': return [node.child];
    default: return [];
  }
}
