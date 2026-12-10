import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeCfg } from '../src/features/context-free-grammar/document.ts';
import { decodePda, decodePost } from '../src/components/machines/machine-document.ts';
import { instructionName } from '../src/components/machines/instruction-name.ts';
import { pdaExamples } from '../src/features/pushdown-automata/examples.ts';
import { postExamples } from '../src/features/post-machine/examples.ts';
import { examplePda, simulate as runPda } from '../src/features/pushdown-automata/model.ts';
import { simulate as runPost } from '../src/features/post-machine/model.ts';
import { graphExamples } from '../src/components/graph/examples.ts';
import { faRules } from '../src/features/finite-automata/model.ts';
import { tgRules } from '../src/features/transition-graph/model.ts';
import { encodeGraph, decodeGraph } from '../src/components/graph/graph-document.ts';
const envelope = (kind, data) => ({format:'fdla-editor.workspace',version:1,kind,...data});
test('unfinished CFG production survives serialization', () => {
  const d=decodeCfg(envelope('cfg',{rows:[{lhs:'S',rhs:'aS,'},{lhs:'A',rhs:''}]}));
  assert.deepEqual(decodeCfg(JSON.parse(JSON.stringify(d))),d);
  assert.throws(()=>decodeCfg({...d,version:2}));
});
test('PDA variants round trip independently', () => {
  const d=decodePda(envelope('pda',{active:'2pda',variants:{pda:examplePda('pda'),dpda:examplePda('dpda'),'2pda':examplePda('2pda')}}));
  d.variants.pda.states[0].symbol='';
  assert.deepEqual(decodePda(JSON.parse(JSON.stringify(d))),d);
  assert.equal(d.variants.dpda.states[0].symbol,'X');
  assert.equal(d.active,'2pda');
});
test('machine examples and operation-local numbering', () => {
  for(const mode of ['pda','dpda','2pda']){
    for(const e of pdaExamples(mode))assert.equal(runPda(e.create(mode),mode,e.word).status,'accepted',e.name);
  }
  const g=examplePda('pda');
  assert.equal(instructionName(g.states[0],g.states),'START');
  assert.equal(instructionName(g.states[1],g.states),'READ₁');
  assert.equal(instructionName(g.states[4],g.states),'READ₂');
  for(const e of postExamples){
    const d=decodePost(envelope('post',{machine:e.create(),excluded:e.excluded}));
    assert.deepEqual(decodePost(JSON.parse(JSON.stringify(d))),d);
    assert.equal(runPost(d.machine,e.word,d.excluded).status,e.name.includes('loop')?'loop':'accepted');
  }
});
test('graph example files round trip and accept the example word',()=>{
  for(const rules of [faRules,tgRules])for(const e of graphExamples(rules)){
    const g=decodeGraph(encodeGraph(e.create(),rules.kind),rules.kind).graph;
    assert.equal(rules.trace(g,e.word).accepted,true,e.name);
  }
});
