import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyPost, examplePost, place, connect, diagnostics, simulate, sync, BLANK } from '../src/features/post-machine/model.ts';

function machine(ops) {
  const g = emptyPost();
  ops.forEach((op, i) => assert.ok(place(g, { x: 288 + (i % 4) * 240, y: 240 + Math.floor(i / 4) * 240 }, op)));
  return g;
}
test('even unary example accepts precisely even lengths', () => {
  const g = examplePost();
  assert.deepEqual(diagnostics(g), []);
  for (const w of ['', 'aa', 'aaaa', BLANK]) assert.equal(simulate(g,w).status,'accepted');
  for (const w of ['a','aaa','b']) assert.equal(simulate(g,w).status,'rejected');
});
test('ADD appends at the right and READ removes from the left', () => {
  const g = machine(['START','ADD','READ','READ','READ','ACCEPT']);
  g.states[1].symbol = 'X'; sync(g);
  for (const [from,to,label] of [[0,1,''],[1,2,''],[2,3,'a'],[3,4,'b'],[4,5,'X']]) assert.equal(connect(g,from,to,label),'');
  const r = simulate(g,'ab',['X']);
  assert.equal(r.status,'accepted');
  assert.deepEqual(r.path[2].store,['a','b','X']);
  assert.deepEqual(r.path[3].store,['b','X']);
  assert.deepEqual(r.path.at(-1).store,[]);
  assert.equal(simulate(g,'X',['X']).status,'rejected');
});
test('determinism and state restrictions', () => {
  const g = machine(['START','READ','ADD','ACCEPT']);
  assert.equal(connect(g,0,1,''),'');
  assert.notEqual(connect(g,0,2,''),'');
  assert.equal(connect(g,1,2,'a'),'');
  assert.notEqual(connect(g,1,3,'a'),'');
  assert.notEqual(connect(g,1,0,'b'),'');
  assert.equal(connect(g,2,3,''),'');
  assert.notEqual(connect(g,2,1,''),'');
  assert.notEqual(connect(g,3,1,''),'');
});
test('missing READ exit rejects and repeated configuration loops', () => {
  const g = machine(['START','READ']);
  assert.equal(connect(g,0,1,''),'');
  assert.equal(simulate(g,'').status,'rejected');
  assert.equal(connect(g,1,1,BLANK),'');
  assert.equal(simulate(g,'').status,'loop');
});
test('unbounded store growth reports unknown', () => {
  const g = machine(['START','ADD']);
  assert.equal(connect(g,0,1,''),'');
  assert.equal(connect(g,1,1,''),'');
  assert.equal(simulate(g,'').status,'unknown');
});

test('ACCEPT does not require an empty store', () => {
  const g = machine(['START','ADD','ACCEPT']);
  assert.equal(connect(g,0,1,''),'');
  assert.equal(connect(g,1,2,''),'');
  const result = simulate(g,'');
  assert.equal(result.status,'accepted');
  assert.deepEqual(result.path.at(-1).store,['X']);
});
