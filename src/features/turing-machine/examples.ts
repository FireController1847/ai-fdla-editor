import { centerExample } from '../../components/graph/model.ts';
import { BLANK, emptyTuring, place, connect, type Operation, type Direction, type TuringMachineModel } from './model.ts';
import type { ExampleOption } from '../../components/workspace/workspace-dialog.ts';
interface Example extends ExampleOption { word: string; excluded: string[]; create: () => TuringMachineModel }
type Edge = [number, number, string, string, Direction];
function build(ops: Operation[], edges: Edge[]): TuringMachineModel {
  const g = emptyTuring();
  ops.forEach((op,i) => { if (!place(g,{x:288+(i%4)*240,y:240+Math.floor(i/4)*240},op)) throw new Error('Invalid example state.'); });
  for(const [from,to,read,write,move] of edges) {
    const error = connect(g,from,to,read,write,move);
    if (error) throw new Error(error);
  }
  return centerExample(g);
}
export const turingExamples: Example[] = [
  { name:'Append a unary symbol', description:'Scan right, then replace the first blank with a.', word:'aaa', excluded:[],
    create:()=>build(['START','ACCEPT'],[[0,0,'a','a','R'],[0,1,BLANK,'a','R']]) },
  { name:'Even unary length', description:'Alternate states while scanning; halt on blank.', word:'aaaa', excluded:[],
    create:()=>build(['START','STATE','ACCEPT','REJECT'],[[0,1,'a','a','R'],[1,0,'a','a','R'],[0,2,BLANK,BLANK,'R'],[1,3,BLANK,BLANK,'R']]) },
  { name:'Binary complement', description:'Replace every 0 with 1 and every 1 with 0.', word:'10110', excluded:[],
    create:()=>build(['START','ACCEPT'],[[0,0,'0','1','R'],[0,0,'1','0','R'],[0,1,BLANK,BLANK,'R']]) },
  { name:'Mark and return', description:'Mark the first a with X, scan to blank, then move left to X.', word:'aaa', excluded:['X'],
    create:()=>build(['START','STATE','STATE','ACCEPT'],[[0,1,'a','X','R'],[1,1,'a','a','R'],[1,2,BLANK,BLANK,'L'],[2,2,'a','a','L'],[2,3,'X','a','R']]) },
  { name:'Equal a, b and c blocks', description:'Recognize aⁿbⁿcⁿ by marking one of each symbol and returning to the left marker.', word:'aabbcc', excluded:['M','A','B','C'],
    create:()=>build(['START','STATE','STATE','STATE','STATE','STATE','STATE','ACCEPT'],[
      [0,1,'a','M','R'],[0,7,BLANK,BLANK,'R'],
      [1,1,'a','a','R'],[1,1,'B','B','R'],[1,2,'b','B','R'],
      [2,2,'b','b','R'],[2,2,'C','C','R'],[2,3,'c','C','L'],
      [3,3,'a','a','L'],[3,3,'b','b','L'],[3,3,'c','c','L'],[3,3,'A','A','L'],[3,3,'B','B','L'],[3,3,'C','C','L'],[3,4,'M','M','R'],
      [4,4,'A','A','R'],[4,1,'a','A','R'],[4,5,'B','B','R'],
      [5,5,'B','B','R'],[5,6,'C','C','R'],[6,6,'C','C','R'],[6,7,BLANK,BLANK,'R']
    ]) },
  { name:'aⁿbⁿaⁿ — Equal three blocks', description:'Mark leading a, middle b and trailing a with distinct work symbols; return to M after each triple.', word:'aabbaa', excluded:['M','A','B','C'],
    create:()=>build(['START','STATE','STATE','STATE','STATE','STATE','STATE','ACCEPT'],[
      [0,1,'a','M','R'],[0,7,BLANK,BLANK,'R'],
      [1,1,'a','a','R'],[1,1,'B','B','R'],[1,2,'b','B','R'],
      [2,2,'b','b','R'],[2,2,'C','C','R'],[2,3,'a','C','L'],
      [3,3,'a','a','L'],[3,3,'b','b','L'],[3,3,'A','A','L'],[3,3,'B','B','L'],[3,3,'C','C','L'],[3,4,'M','M','R'],
      [4,4,'A','A','R'],[4,1,'a','A','R'],[4,5,'B','B','R'],
      [5,5,'B','B','R'],[5,6,'C','C','R'],[6,6,'C','C','R'],[6,7,BLANK,BLANK,'R']
    ]) },
  { name:'Repeated configuration', description:'Move right and left forever on a blank tape.', word:'', excluded:[],
    create:()=>build(['START','STATE'],[[0,1,BLANK,BLANK,'R'],[1,0,BLANK,BLANK,'L']]) },
  { name:'Left boundary crash', description:'Attempt to move left from cell zero.', word:'', excluded:[],
    create:()=>build(['START','ACCEPT'],[[0,1,BLANK,BLANK,'L']]) }
];
