import { centerExample } from '../../components/graph/model.ts';
import { BLANK, examplePda, emptyPda, place, connect, sync, type Mode, type Operation } from './model.ts';
import type { ExampleOption } from '../../components/workspace/workspace-dialog.ts';
import type { PdaMachine } from './model.ts';
interface Example extends ExampleOption { word: string; create: (mode: Mode) => PdaMachine }
function build(mode: Mode, ops: Operation[], edges: [number,number,string][], second: number[] = []): PdaMachine {
  const g = emptyPda();
  ops.forEach((op,i) => place(g,{x:288+(i%4)*240,y:240+Math.floor(i/4)*240},op));
  for (const i of second) g.states[i].stack = 2;
  sync(g);
  for (const [from,to,label] of edges) { const error = connect(g,mode,from,to,label); if (error) throw new Error(error); }
  return centerExample(g);
}
export function pdaExamples(mode: Mode): Example[] {
  const items: Example[] = [
    { name:'aⁿbⁿ — Equal a and b blocks', description:'aⁿbⁿ using the stack, including Λ.', word:'aabb', create:examplePda },
    { name:'Even number of a symbols', description:'Two READ instructions alternate until blank.', word:'aaaa', create:m=>build(m,['START','READ','READ','ACCEPT','REJECT'],[[0,1,''],[1,2,'a'],[2,1,'a'],[1,3,BLANK],[2,4,BLANK]]) },
    { name:'Push and pop a marker', description:'Push X, pop it, then accept empty input.', word:'', create:m=>build(m,['START','PUSH','POP','ACCEPT'],[[0,1,''],[1,2,''],[2,3,'X']]) }
  ];
  if (mode === 'pda') items.push({ name:'Nondeterministic choice', description:'Two START exits; one reaches ACCEPT.', word:'', create:m=>build(m,['START','ACCEPT','REJECT'],[[0,1,''],[0,2,'']]) });
  if (mode === '2pda') items.push({ name:'Transfer between stacks', description:'Pop a marker from stack 1 and push it to stack 2.', word:'', create:m=>build(m,['START','PUSH','POP','PUSH','POP','ACCEPT'],[[0,1,''],[1,2,''],[2,3,'X'],[3,4,''],[4,5,'X']],[3,4]) });
  if (mode === '2pda') items.push({
    name:'aⁿbⁿaⁿ — Equal three blocks',
    description:'Count leading a on stack 1, transfer one marker per b to stack 2, then match the trailing a.',
    word:'aabbaa',
    create:m=>build(m,['START','READ','PUSH','POP','PUSH','READ','POP','POP','READ','POP','POP','ACCEPT'],
      [[0,1,''],[1,2,'a'],[2,1,''],[1,3,'b'],[3,4,'X'],[4,5,''],[5,3,'b'],[5,6,'a'],[6,7,BLANK],[7,8,'X'],[8,7,'a'],[8,9,BLANK],[9,11,BLANK],[1,10,BLANK],[10,11,BLANK]],[4,7,9])
  });
  return items;
}
