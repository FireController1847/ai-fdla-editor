import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLANK, emptyTuring, place, connect, diagnostics, simulate, replaceInstruction, parseInstruction } from '../src/features/turing-machine/model.ts';
import { turingExamples } from '../src/features/turing-machine/examples.ts';
import { decodeTuring } from '../src/features/turing-machine/document.ts';
function graph(ops) {
  const g=emptyTuring();
  ops.forEach((op,i)=>assert.ok(place(g,{x:288+(i%4)*240,y:240+Math.floor(i/4)*240},op)));
  return g;
}
const example = name => turingExamples.find(e=>e.name===name);
test('all TM examples and JSON round trips',()=>{
  for(const e of turingExamples) {
    const d=decodeTuring({format:'fdla-editor.workspace',version:1,kind:'tm',machine:e.create(),excluded:e.excluded});
    assert.deepEqual(decodeTuring(JSON.parse(JSON.stringify(d))),d);
    assert.deepEqual(diagnostics(d.machine),[]);
    const expected=e.name==='Repeated configuration'?'loop':e.name==='Left boundary crash'?'crashed':'accepted';
    assert.equal(simulate(d.machine,e.word,d.excluded).status,expected,e.name);
  }
});
test('append and complement write to the actual tape',()=>{
  const append=example('Append a unary symbol');
  const r=simulate(append.create(),'aaa');
  assert.equal(r.status,'accepted');
  assert.equal(r.path.at(-1).tape.join(''),'aaaa');
  assert.equal(r.path.at(-1).head,4);
  assert.equal(r.path[0].tape.join(''),'aaa');
  const flip=example('Binary complement');
  assert.equal(simulate(flip.create(),'10110').path.at(-1).tape.join(''),'01001');
});
test('equal three blocks, not merely equal total counts',()=>{
  const e=example('Equal a, b and c blocks'),g=e.create();
  for(const word of ['','abc','aabbcc','aaabbbccc']) assert.equal(simulate(g,word,e.excluded).status,'accepted',word);
  for(const word of ['a','ab','aabcc','aabbc','aabbbccc','abcabc','aabcbc','abcc','acb','M']) assert.notEqual(simulate(g,word,e.excluded).status,'accepted',word);
});
test('one rule per read symbol; edit is atomic',()=>{
  const g=graph(['START','STATE','ACCEPT']);
  assert.equal(connect(g,0,1,'a','X','R'),'');
  assert.notEqual(connect(g,0,2,'a','a','L'),'');
  assert.equal(connect(g,0,2,BLANK,BLANK,'R'),'');
  const edge=g.transitions[0], original=edge.symbol;
  assert.notEqual(replaceInstruction(g,edge,BLANK,'a','R'),'');
  assert.equal(g.transitions[0].symbol,original);
  assert.equal(replaceInstruction(g,edge,'b','X','R'),'');
  assert.deepEqual(parseInstruction(g.transitions.find(t=>t.to===1).symbol),{read:'b',write:'X',move:'R'});
  assert.notEqual(connect(g,2,0,'a','a','R'),'');
});
test('no matching read and left boundary crash are distinct from loop and limit',()=>{
  const g=graph(['START','ACCEPT']);
  assert.equal(simulate(g,'').status,'crashed');
  assert.equal(connect(g,0,1,BLANK,'a','L'),'');
  const crash=simulate(g,'');
  assert.equal(crash.status,'crashed');
  assert.equal(crash.path.at(-1).head,0);
  const loop=graph(['START','STATE']);
  assert.equal(connect(loop,0,1,BLANK,BLANK,'R'),'');
  assert.equal(connect(loop,1,0,BLANK,BLANK,'L'),'');
  assert.equal(simulate(loop,'').status,'loop');
  const limit=graph(['START']);
  assert.equal(connect(limit,0,0,BLANK,BLANK,'R'),'');
  assert.equal(simulate(limit,'').status,'unknown');
});
test('blank write removes trailing nonblank contents and acceptance may occur with unread input',()=>{
  const g=graph(['START','ACCEPT']);
  assert.equal(connect(g,0,1,'a',BLANK,'R'),'');
  const r=simulate(g,'a');
  assert.equal(r.status,'accepted');
  assert.deepEqual(r.path.at(-1).tape,[]);
  assert.equal(simulate(g,'aaa').status,'accepted');
});
test('reject malformed instructions on import but preserve incomplete drafts',()=>{
  const g=graph(['START','STATE']);
  assert.equal(connect(g,0,1,'a','a','R'),'');
  const payload={format:'fdla-editor.workspace',version:1,kind:'tm',machine:g,excluded:[]};
  assert.equal(decodeTuring(payload).machine.states.length,2);
  g.transitions[0].symbol='a/a/N';
  assert.throws(()=>decodeTuring(payload));
});
