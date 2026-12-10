import { BLANK, examplePost, emptyPost, place, connect, type Operation, type PostMachineModel } from './model.ts';
import type { ExampleOption } from '../../components/workspace/workspace-dialog.ts';
interface Example extends ExampleOption { word: string; excluded: string[]; create: () => PostMachineModel }
function build(ops: Operation[], edges: [number,number,string][]): PostMachineModel {
  const g = emptyPost();
  ops.forEach((op,i)=>place(g,{x:288+(i%4)*240,y:240+Math.floor(i/4)*240},op));
  for(const [from,to,label] of edges) { const error=connect(g,from,to,label); if(error) throw new Error(error); }
  return g;
}
export const postExamples: Example[] = [
  { name:'Even unary length', description:'Accepts even numbers of a, including Λ.', word:'aaaa', excluded:[], create:examplePost },
  { name:'Append a work marker', description:'ADD X, then READ a and X in FIFO order.', word:'a', excluded:['X'], create:()=>build(['START','ADD','READ','READ','ACCEPT'],[[0,1,''],[1,2,''],[2,3,'a'],[3,4,'X']]) },
  { name:'Empty-store loop', description:'READ repeatedly on an empty store; demonstrates loop detection.', word:'', excluded:[], create:()=>build(['START','READ'],[[0,1,''],[1,1,BLANK]]) }
];
