import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postExamples } from '../src/features/post-machine/examples.ts';
import { simulate, diagnostics } from '../src/features/post-machine/model.ts';
import { decodePost } from '../src/components/machines/machine-document.ts';
test('Post Machine aⁿbⁿaⁿ recognizes exactly equal ordered blocks',()=>{
  const e=postExamples.find(e=>e.name.startsWith('aⁿbⁿaⁿ'));
  const d=decodePost({format:'fdla-editor.workspace',version:1,kind:'post',machine:e.create(),excluded:e.excluded});
  assert.deepEqual(diagnostics(d.machine),[]);
  for(let length=0;length<=10;length++)for(let i=0;i<2**length;i++){
    const w=Array.from({length},(_,j)=>i>>j&1?'b':'a').join('');
    const n=length/3, expected=Number.isInteger(n)&&w==='a'.repeat(n)+'b'.repeat(n)+'a'.repeat(n);
    assert.equal(simulate(d.machine,w,d.excluded).status==='accepted',expected,w);
  }
  for(const w of ['M','C','aM','aCb'])assert.equal(simulate(d.machine,w,d.excluded).status,'rejected');
});
