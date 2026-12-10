import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examplePda, emptyPda, place, connect, simulate, diagnostics, BLANK, sync } from '../src/features/pushdown-automata/model.ts';

test('PDA example recognizes equal blocks, including the empty word', () => {
  for (const mode of ['pda','dpda','2pda']) {
    const g = examplePda(mode);
    assert.deepEqual(diagnostics(g, mode), []);
    for (const word of ['', 'ab', 'aabb', 'aaabbb']) assert.equal(simulate(g, mode, word).status, 'accepted', word);
    for (const word of ['a', 'b', 'abb', 'aba']) assert.equal(simulate(g, mode, word).status, 'rejected', word);
  }
});
test('DPDA rejects duplicate branches; PUSH rejects multiple exits', () => {
  const g = examplePda('dpda');
  assert.notEqual(connect(g, 'dpda', 1, 6, 'a'), '');
  assert.notEqual(connect(g, 'dpda', 2, 6, ''), '');
  assert.notEqual(connect(g, 'dpda', 6, 1, ''), '');
  assert.notEqual(connect(g, 'dpda', 1, 0, 'c'), '');
});
test('two-stack instructions use the selected stack independently', () => {
  const g = emptyPda();
  for (const [i, op] of ['START','PUSH','POP','ACCEPT'].entries()) place(g, { x: 288 + i * 240, y: 480 }, op);
  g.states[1].stack = 2;
  g.states[2].stack = 2;
  sync(g);
  assert.equal(connect(g, '2pda', 0, 1, ''), '');
  assert.equal(connect(g, '2pda', 1, 2, ''), '');
  assert.equal(connect(g, '2pda', 2, 3, 'X'), '');
  const r = simulate(g, '2pda', '');
  assert.equal(r.status, 'accepted');
  assert.deepEqual(r.path[2].stacks, [[], ['X']]);
  assert.deepEqual(r.path.at(-1).stacks, [[], []]);
  assert.ok(diagnostics(g, 'pda').length);
});
test('nondeterministic start may choose accepting branch', () => {
  const g = emptyPda();
  for (const [i, op] of ['START','REJECT','ACCEPT'].entries()) place(g, { x: 288 + i * 240, y: 480 }, op);
  assert.equal(connect(g, 'pda', 0, 1, ''), '');
  assert.equal(connect(g, 'pda', 0, 2, ''), '');
  assert.equal(simulate(g, 'pda', '').status, 'accepted');
  assert.ok(diagnostics(g, 'dpda').length);
});

test('triangle denotes blank and cannot become an input symbol', () => {
  const g = examplePda('pda');
  assert.equal(BLANK, 'Δ');
  assert.equal(simulate(g, 'pda', BLANK).status, 'accepted');
  assert.ok(!g.alphabet.includes(BLANK));
  assert.ok(g.transitions.some(t => t.symbol === BLANK));
});
