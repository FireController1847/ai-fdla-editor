import { test } from 'node:test';
import assert from 'node:assert/strict';
import { graphExamples } from '../src/components/graph/examples.ts';
import { faRules } from '../src/features/finite-automata/model.ts';
import { tgRules } from '../src/features/transition-graph/model.ts';
import { pdaExamples } from '../src/features/pushdown-automata/examples.ts';
import { BLANK, emptyPda, place, connect, initialize, nextConfigurations, simulate } from '../src/features/pushdown-automata/model.ts';
import { turingExamples } from '../src/features/turing-machine/examples.ts';
import { simulate as runTuring } from '../src/features/turing-machine/model.ts';

function* words(max) {
  for(let n=0;n<=max;n++)for(let i=0;i<2**n;i++)yield Array.from({length:n},(_,j)=>i>>j&1?'b':'a').join('');
}
test('EVEN-EVEN checks independent parities',()=>{
  for(const rules of [faRules,tgRules]){
    const example=graphExamples(rules).find(e=>e.name==='EVEN-EVEN');
    const graph=example.create();
    assert.deepEqual(rules.issues(graph),[]);
    for(const word of words(7)){
      const a=Array.from(word).filter(c=>c==='a').length;
      assert.equal(rules.trace(graph,word).accepted,a%2===0&&(word.length-a)%2===0,word);
    }
  }
});
test('aⁿbⁿ in all PDA variants',()=>{
  for(const mode of ['pda','dpda','2pda']){
    const e=pdaExamples(mode).find(e=>e.name.startsWith('aⁿbⁿ —'));
    const g=e.create(mode);
    for(const word of words(7)){
      const n=word.length/2;
      assert.equal(simulate(g,mode,word).status==='accepted',Number.isInteger(n)&&word==='a'.repeat(n)+'b'.repeat(n),word);
    }
  }
});
test('aⁿbⁿaⁿ requires both stacks or a TM',()=>{
  assert.ok(!pdaExamples('pda').some(e=>e.name.startsWith('aⁿbⁿaⁿ')));
  assert.ok(!pdaExamples('dpda').some(e=>e.name.startsWith('aⁿbⁿaⁿ')));
  const e=pdaExamples('2pda').find(e=>e.name.startsWith('aⁿbⁿaⁿ'));
  const tm=turingExamples.find(e=>e.name.startsWith('aⁿbⁿaⁿ'));
  const g=e.create('2pda'), t=tm.create();
  for(const word of words(9)){
    const n=word.length/3;
    const expected=Number.isInteger(n)&&word==='a'.repeat(n)+'b'.repeat(n)+'a'.repeat(n);
    assert.equal(simulate(g,'2pda',word).status==='accepted',expected,'2PDA '+word);
    assert.equal(runTuring(t,word,tm.excluded).status==='accepted',expected,'TM '+word);
  }
});
test('manual START choices preserve the predecessor and allow alternate outcomes',()=>{
  const e=pdaExamples('pda').find(e=>e.name==='Nondeterministic choice'), g=e.create('pda');
  const start=initialize(g,'pda','').choices[0];
  const next=nextConfigurations(g,'',start,0);
  assert.equal(next.choices.length,2);
  assert.deepEqual(start.stacks,[[],[]]);
  const statuses=next.choices.map(c=>nextConfigurations(g,'',c,1).status).sort();
  assert.deepEqual(statuses,['accepted','rejected']);
  assert.deepEqual(nextConfigurations(g,'',start,0),next);
  assert.equal(simulate(g,'pda','').status,'accepted');
});
test('manual READ and POP choices consume input and stack only once',()=>{
  const g=emptyPda();
  const operations=['START','PUSH','READ','POP','ACCEPT','REJECT'];
  operations.forEach((op,i)=>assert.ok(place(g,{x:288+(i%4)*240,y:240+Math.floor(i/4)*240},op)));
  for(const [from,to,label] of [[0,1,''],[1,2,''],[2,3,'a'],[2,5,'a'],[2,5,BLANK],[3,4,'X'],[3,5,'X']])assert.equal(connect(g,'pda',from,to,label),'');
  let c=initialize(g,'pda','a').choices[0];
  c=nextConfigurations(g,'a',c,0).choices[0];
  c=nextConfigurations(g,'a',c,1).choices[0];
  assert.deepEqual(c.stacks,[['X'],[]]);
  const read=nextConfigurations(g,'a',c,2);
  assert.equal(read.choices.length,2);
  assert.ok(read.choices.every(n=>n.offset===1));
  assert.equal(c.offset,0);
  const pop=read.choices.find(n=>n.state===3);
  const next=nextConfigurations(g,'a',pop,3);
  assert.equal(next.choices.length,2);
  assert.ok(next.choices.every(n=>n.stacks[0].length===0));
  assert.deepEqual(pop.stacks,[['X'],[]]);
  assert.equal(nextConfigurations(g,'a',next.choices.find(n=>n.state===4),4).status,'accepted');
  assert.equal(nextConfigurations(g,'a',next.choices.find(n=>n.state===5),4).status,'rejected');
});
