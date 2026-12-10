import { centerExample } from '../../components/graph/model.ts';
import { BLANK, examplePost, emptyPost, place, connect, type Operation, type PostMachineModel } from './model.ts';
import type { ExampleOption } from '../../components/workspace/workspace-dialog.ts';
interface Example extends ExampleOption { word: string; excluded: string[]; create: () => PostMachineModel }
function build(ops: Operation[], edges: [number,number,string][]): PostMachineModel {
  const g = emptyPost();
  ops.forEach((op,i)=>place(g,{x:288+(i%4)*240,y:240+Math.floor(i/4)*240},op));
  for(const [from,to,label] of edges) { const error=connect(g,from,to,label); if(error) throw new Error(error); }
  return centerExample(g);
}
// First rotate the input once, marking trailing a as C. Each subsequent
// rotation consumes exactly one a, b and C; M marks the end of a round.
function equalThreeBlocks(): PostMachineModel {
  const g = emptyPost();
  const nodes: [Operation, string][] = [
    ['START',''],['ADD','M'],['READ',''],['ADD','a'],['ADD','b'],
    ['READ',''],['ADD','C'],['READ',''],['ADD','M'],['READ',''],
    ['READ',''],['ADD','a'],['READ',''],['ADD','b'],['READ',''],
    ['ADD','C'],['ACCEPT','']
  ];
  nodes.forEach(([op,symbol],i) => {
    const node=place(g,{x:168+(i%5)*240,y:144+Math.floor(i/5)*192},op);
    if(!node)throw new Error('Invalid example position.');
    if(op==='ADD')node.symbol=symbol;
  });
  const edges: [number,number,string][] = [
    [0,1,''],[1,2,''],[2,3,'a'],[3,2,''],[2,4,'b'],[4,5,''],
    [2,8,'M'],[5,4,'b'],[5,6,'a'],[6,7,''],[5,8,'M'],
    [7,6,'a'],[7,8,'M'],
    [8,9,''],[9,16,'M'],[9,10,'a'],[10,11,'a'],[11,10,''],
    [10,12,'b'],[12,13,'b'],[13,12,''],[12,14,'C'],
    [14,15,'C'],[15,14,''],[14,8,'M']
  ];
  for(const [from,to,label] of edges) { const error=connect(g,from,to,label); if(error)throw new Error(error); }
  return centerExample(g);
}
export const postExamples: Example[] = [
  { name:'aⁿbⁿaⁿ — Equal three blocks', description:'Mark the trailing a block, then rotate the FIFO store and consume one of each block per round.', word:'aabbaa', excluded:['M','C'], create:equalThreeBlocks },
  { name:'Even unary length', description:'Accepts even numbers of a, including Λ.', word:'aaaa', excluded:[], create:examplePost },
  { name:'Append a work marker', description:'ADD X, then READ a and X in FIFO order.', word:'a', excluded:['X'], create:()=>build(['START','ADD','READ','READ','ACCEPT'],[[0,1,''],[1,2,''],[2,3,'a'],[3,4,'X']]) },
  { name:'Empty-store loop', description:'READ repeatedly on an empty store; demonstrates loop detection.', word:'', excluded:[], create:()=>build(['START','READ'],[[0,1,''],[1,1,BLANK]]) }
];
