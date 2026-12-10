import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, summarize } from '../src/features/context-free-grammar/model.ts';
import { membership } from '../src/features/context-free-grammar/membership.ts';
import { emptyGraph, addState, removeState, removeEdge, replaceLabel } from '../src/components/graph/model.ts';
import { encodeGraph, decodeGraph } from '../src/components/graph/graph-document.ts';
import { faRules, completeWithSink } from '../src/features/finite-automata/model.ts';
import { tgRules } from '../src/features/transition-graph/model.ts';

function grammar(rows) {
  const result = validate(rows.map(([lhs, rhs], id) => ({ id, lhs, rhs })));
  assert.deepEqual(result.issues, []);
  assert.ok(result.grammar);
  return result.grammar;
}
test('unit self recursion does not create additional terminals', () => {
  const g = grammar([['S', 'S, a']]);
  assert.equal(membership(g, 'a').status, 'accepted');
  assert.equal(membership(g, 'aaaaaaa').status, 'rejected');
});
test('productive direct recursion generates seven a symbols', () => {
  for (const rhs of ['Sa, a', 'aS, a', 'SS, a']) {
    const g = grammar([['S', rhs]]);
    const result = membership(g, 'aaaaaaa');
    assert.equal(result.status, 'accepted', rhs);
    assert.equal(result.steps.at(-1).form, 'aaaaaaa');
    assert.equal(membership(g, '').status, 'rejected');
  }
});
test('indirect recursion and nullable cycles terminate', () => {
  const g = grammar([['S', 'A'], ['A', 'Sa, Λ']]);
  assert.deepEqual(g.terminals, ['a']);
  assert.deepEqual(g.nonterminals, ['S', 'A']);
  assert.equal(membership(g, 'aaaaaaa').status, 'accepted');
  assert.equal(membership(g, '').status, 'accepted');
  assert.deepEqual(summarize(g).nullable, ['S', 'A']);
});
test('right-side-only uppercase symbols are inferred, not terminals', () => {
  const g = grammar([['S', 'A, a']]);
  assert.deepEqual(g.nonterminals, ['S', 'A']);
  assert.deepEqual(summarize(g).unproductive, ['A']);
  assert.equal(membership(g, 'a').status, 'accepted');
});
function graph() {
  const g = emptyGraph();
  assert.ok(addState(g, { x: 600, y: 480 }));
  assert.ok(addState(g, { x: 840, y: 480 }, true));
  return g;
}
test('FA alphabet follows creation, removal, and strict completeness', () => {
  const g = graph();
  assert.deepEqual(g.alphabet, []);
  assert.equal(faRules.connect(g, 0, 1, 'z'), '');
  assert.deepEqual(g.alphabet, ['z']);
  assert.ok(faRules.issues(g).length);
  assert.equal(faRules.connect(g, 0, 0, 'z') !== '', true);
  assert.equal(faRules.connect(g, 0, 1, 'Λ') !== '', true);
  assert.equal(faRules.connect(g, 1, 1, 'z'), '');
  assert.deepEqual(faRules.issues(g), []);
  assert.equal(faRules.trace(g, 'zzz').accepted, true);
  assert.equal(faRules.connect(g, 0, 0, 'b'), '');
  assert.ok(faRules.issues(g).length);
  assert.equal(completeWithSink(g), true);
  assert.deepEqual(faRules.issues(g), []);
  removeState(g, 2);
  removeEdge(g, 0, 0, 'b');
  assert.deepEqual(g.alphabet, ['z']);
  assert.deepEqual(faRules.issues(g), []);
});
test('TG infers individual symbols, handles null labels and replacement', () => {
  const g = graph();
  assert.equal(tgRules.connect(g, 0, 1, 'Λ'), '');
  assert.deepEqual(g.alphabet, []);
  assert.equal(tgRules.trace(g, '').accepted, true);
  assert.equal(tgRules.connect(g, 0, 1, 'aba'), '');
  assert.deepEqual(g.alphabet, ['a', 'b']);
  assert.equal(tgRules.trace(g, 'aba').accepted, true);
  const edge = g.transitions.find(t => t.symbol === 'aba');
  assert.equal(replaceLabel(g, tgRules, edge, 'c'), '');
  assert.deepEqual(g.alphabet, ['c']);
  assert.equal(tgRules.trace(g, 'c').accepted, true);
  assert.equal(replaceLabel(g, tgRules, g.transitions.find(t => t.symbol === 'c'), 'Λ') !== '', true);
  assert.deepEqual(g.alphabet, ['c']);
  removeState(g, 1);
  assert.deepEqual(g.alphabet, []);
});
test('v1 graph files infer rather than retain unused declarations', () => {
  const g = graph();
  assert.equal(faRules.connect(g, 0, 1, 'x'), '');
  const exported = encodeGraph(g, 'fa');
  assert.deepEqual(exported.graph.alphabet, ['x']);
  exported.graph.alphabet = ['x', 'y'];
  const imported = decodeGraph(exported, 'fa').graph;
  assert.deepEqual(imported.alphabet, ['x']);
  assert.equal(imported.transitions.length, 1);
  assert.deepEqual(encodeGraph(graph(), 'tg').graph.alphabet, []);
});

test('existing graph documents may use Greek terminal letters', () => {
  const g = graph();
  assert.equal(tgRules.connect(g, 0, 1, 'λ'), '');
  const loaded = decodeGraph(encodeGraph(g, 'tg'), 'tg').graph;
  assert.deepEqual(loaded.alphabet, ['λ']);
  assert.equal(tgRules.trace(loaded, 'λ').accepted, true);
  assert.equal(tgRules.trace(loaded, '').accepted, false);
});

test('distinct leftmost derivations for ambiguous input', () => {
  const g = grammar([['S', 'SS, a']]);
  const r = membership(g, 'aaa');
  assert.equal(r.status, 'accepted');
  assert.equal(r.derivations.length, 2);
  assert.equal(r.exhaustive, true);
  assert.ok(r.derivations.every(d => d.steps.at(-1).form === 'aaa'));
});
test('unit cycles yield multiple witnesses without affecting recognition', () => {
  const r = membership(grammar([['S', 'S, a']]), 'a');
  assert.equal(r.status, 'accepted');
  assert.ok(r.derivations.length > 1);
  assert.equal(r.exhaustive, false);
});
