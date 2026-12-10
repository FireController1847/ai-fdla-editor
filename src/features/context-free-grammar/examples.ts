export const examples = [
  { name: 'Simple productions', rows: [['S', 'A, a'], ['A', 'a']], word: 'a' },
  { name: 'aⁿbⁿ — Equal a and b blocks', rows: [['S', 'aSb, Λ']], word: 'aabb' },
  { name: 'One or more a (left recursion)', rows: [['S', 'Sa, a']], word: 'aaaaaaa' },
  { name: 'Ambiguous grammar', rows: [['S', 'SS, a']], word: 'aaa' },
  { name: 'Unit and null productions', rows: [['S', 'AB'], ['A', 'aA, Λ'], ['B', 'b']], word: 'aab' }
];
