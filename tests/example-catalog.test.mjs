import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examples as reExamples } from '../src/features/regular-expression/examples.ts';
import { inferAlphabet, parseExpression } from '../src/features/regular-expression/expression.ts';
import { accepts, compileExpression, enumerate } from '../src/features/regular-expression/matcher.ts';
import { examples as cfgExamples } from '../src/features/context-free-grammar/examples.ts';
import { validate } from '../src/features/context-free-grammar/model.ts';
import { membership } from '../src/features/context-free-grammar/membership.ts';
import { graphExamples } from '../src/components/graph/examples.ts';
import { faRules } from '../src/features/finite-automata/model.ts';
import { tgRules } from '../src/features/transition-graph/model.ts';
import { pdaExamples } from '../src/features/pushdown-automata/examples.ts';
import { diagnostics as pdaIssues, simulate as runPda } from '../src/features/pushdown-automata/model.ts';
import { postExamples } from '../src/features/post-machine/examples.ts';
import { diagnostics as postIssues, simulate as runPost } from '../src/features/post-machine/model.ts';
import { turingExamples } from '../src/features/turing-machine/examples.ts';
import { diagnostics as tmIssues, simulate as runTm, displayInstruction } from '../src/features/turing-machine/model.ts';
import { GRID, WIDTH, HEIGHT, displayLabel } from '../src/components/graph/model.ts';
import { fitGraph } from '../src/components/graph/camera.ts';
import { routeEdges } from '../src/components/graph/routing.ts';
import { NODE_DIMENSIONS } from '../src/components/graph/node-shape.ts';
function* words(alphabet='ab', max=6) {
  let level=[''];
  for(let n=0;n<=max;n++){
    yield* level;
    level=level.flatMap(w=>Array.from(alphabet,s=>w+s));
  }
}
const equalBlocks=(w,blocks)=>Number.isInteger(w.length/blocks.length)&&w===Array.from(blocks,s=>s.repeat(w.length/blocks.length)).join('');
const parity=w=>[...w].filter(s=>s==='a').length%2===0;
const evenEven=w=>parity(w)&&w.length%2===0;
const languages={
  'Ends in a':w=>w.endsWith('a'),
  'Contains aa':w=>w.includes('aa'),
  'Alternating ab pairs':w=>/^(ab)*$/.test(w),
  'Null word or ab':w=>w===''||w==='ab',
  'EVEN-EVEN':evenEven,
  'Even number of a symbols':parity,
  'Exactly ab':w=>w==='ab',
  'Ends in ab':w=>w.endsWith('ab'),
  'Repeating ab pairs':w=>/^(ab)*$/.test(w),
  'Null word or a':w=>w===''||w==='a',
  'Multiple starts':w=>w==='a'||w==='bb',
  'Simple productions':w=>w==='a',
  'aⁿbⁿ — Equal a and b blocks':w=>equalBlocks(w,'ab'),
  'One or more a (left recursion)':w=>/^a+$/.test(w),
  'Ambiguous grammar':w=>/^a+$/.test(w),
  'Unit and null productions':w=>/^a*b$/.test(w)
};
function centered(g,shape=()=> 'circle',label=displayLabel) {
  const xs=g.states.map(s=>s.x),ys=g.states.map(s=>s.y);
  assert.ok(Math.abs(Math.min(...xs)+Math.max(...xs)-WIDTH)<=GRID);
  assert.ok(Math.abs(Math.min(...ys)+Math.max(...ys)-HEIGHT)<=GRID);
  for(const s of g.states){
    assert.equal(s.x%GRID,0);assert.equal(s.y%GRID,0);
    assert.ok(s.x>=96&&s.x<=WIDTH-96&&s.y>=96&&s.y<=HEIGHT-96);
  }
  const routes=routeEdges(g,shape);
  const viewport={width:720,height:560};
  const fit=fitGraph(g,routes,viewport,shape,label);
  const hw=viewport.width*50/fit.zoom,hh=viewport.height*50/fit.zoom;
  function visible(x,y,rx=0,ry=rx) {
    assert.ok(Math.abs(x-fit.center.x)+rx<=hw+0.001,'horizontal fit');
    assert.ok(Math.abs(y-fit.center.y)+ry<=hh+0.001,'vertical fit');
  }
  for(const s of g.states){
    const d=NODE_DIMENSIONS[shape(s)];
    visible(s.x,s.y,d.x,d.y);
    if(g.starts.includes(s.id))visible(s.x-d.x-45,s.y,4);
  }
  for(const route of routes){
    const labelText=route.symbols.map(label).filter(Boolean).join(', ');
    if(labelText)visible(route.label.x,route.label.y,Math.max(25,Array.from(labelText).length*8+12)/2,12);
    const p=route.path.match(/-?\d+(?:\.\d+)?/g).map(Number);
    for(let i=0;i<p.length;i+=2)visible(p[i],p[i+1],6);
  }
}
const instructionShape=s=>s.operation==='READ'||s.operation==='POP'?'diamond':s.operation==='ADD'||s.operation==='PUSH'?'rectangle':'oval';
for(const e of reExamples)test('RE example: '+e.label,()=>{
  const machine=compileExpression(parseExpression(e.source));
  for(const w of words())assert.equal(accepts(machine,w),languages[e.label](w),w);
});
test('RE inferred alphabet excludes operators and permits null-only expressions',()=>{
  assert.deepEqual(inferAlphabet(' (z+2+Λ)⁺ z* '),['2','z']);
  assert.deepEqual(inferAlphabet('Λ'),[]);
  const machine=compileExpression(parseExpression('Λ'));
  assert.equal(accepts(machine,''),true);
  assert.equal(accepts(machine,'a'),false);
  assert.deepEqual(enumerate(machine,[],6),{words:[''],truncated:false});
  assert.throws(()=>parseExpression('a?'));
  assert.throws(()=>parseExpression('abcdefghijklmnopq'));
});
for(const e of cfgExamples)test('CFG example: '+e.name,()=>{
  const result=validate(e.rows.map(([lhs,rhs],id)=>({id,lhs,rhs})));
  assert.deepEqual(result.issues,[]);
  assert.equal(membership(result.grammar,e.word).status,'accepted');
  for(const w of words('ab',5))assert.equal(membership(result.grammar,w).status==='accepted',languages[e.name](w),w);
});
for(const rules of [faRules,tgRules])for(const e of graphExamples(rules))test(rules.kind+' example: '+e.name,()=>{
  const g=e.create();centered(g);
  assert.deepEqual(rules.issues(g),[]);
  assert.equal(rules.trace(g,e.word).accepted,true);
  for(const w of words())assert.equal(rules.trace(g,w).accepted,languages[e.name](w),w);
});
for(const mode of ['pda','dpda','2pda'])for(const e of pdaExamples(mode))test(mode+' example: '+e.name,()=>{
  const g=e.create(mode);centered(g,instructionShape,s=>s);
  assert.deepEqual(pdaIssues(g,mode),[]);
  assert.equal(runPda(g,mode,e.word).status,'accepted');
  const expected=e.name.startsWith('aⁿbⁿaⁿ')?w=>equalBlocks(w,'aba'):e.name.startsWith('aⁿbⁿ')?w=>equalBlocks(w,'ab'):e.name.startsWith('Even number')?w=>/^(aa)*$/.test(w):w=>w==='';
  for(const w of words())assert.equal(runPda(g,mode,w).status==='accepted',expected(w),w);
});
for(const e of postExamples)test('PM example: '+e.name,()=>{
  const g=e.create();centered(g,instructionShape,s=>s);
  assert.deepEqual(postIssues(g),[]);
  if(e.name==='Empty-store loop'){assert.equal(runPost(g,'',e.excluded).status,'loop');return;}
  const expected=e.name.startsWith('aⁿbⁿaⁿ')?w=>equalBlocks(w,'aba'):e.name==='Even unary length'?w=>/^(aa)*$/.test(w):w=>w==='a';
  assert.equal(runPost(g,e.word,e.excluded).status,'accepted');
  for(const w of words())assert.equal(runPost(g,w,e.excluded).status==='accepted',expected(w),w);
});
for(const e of turingExamples)test('TM example: '+e.name,()=>{
  const g=e.create();centered(g,s=>s.operation==='STATE'?'circle':'oval',displayInstruction);
  assert.deepEqual(tmIssues(g),[]);
  const run=w=>runTm(g,w,e.excluded);
  const expected=e.name==='Repeated configuration'?'loop':e.name==='Left boundary crash'?'crashed':'accepted';
  assert.equal(run(e.word).status,expected);
  if(expected!=='accepted')return;
  let predicate,alphabet='ab';
  switch(e.name){
    case 'Append a unary symbol':predicate=w=>/^a*$/.test(w);break;
    case 'Even unary length':predicate=w=>/^(aa)*$/.test(w);break;
    case 'Binary complement':alphabet='01';predicate=()=>true;break;
    case 'Mark and return':predicate=w=>/^a+$/.test(w);break;
    case 'Equal a, b and c blocks':alphabet='abc';predicate=w=>equalBlocks(w,'abc');break;
    default:assert.ok(e.name.startsWith('aⁿbⁿaⁿ'));predicate=w=>equalBlocks(w,'aba');
  }
  for(const w of words(alphabet,5))assert.equal(run(w).status==='accepted',predicate(w),w);
});
