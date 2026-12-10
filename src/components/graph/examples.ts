import { centerExample, type GraphMachine, type GraphRules } from './model.ts';
import type { ExampleOption } from '../workspace/workspace-dialog.ts';
export interface GraphExample extends ExampleOption { create: () => GraphMachine; word: string }
function graph(states: number, finals: number[], edges: [number, number, string][], starts = [0]): GraphMachine {
  return { nextId: states, starts, alphabet: [...new Set(edges.flatMap(e => Array.from(e[2])))].sort(),
    states: Array.from({ length: states }, (_, id) => ({ id, name: 'q' + id, x: 480 + id * 240, y: 480, final: finals.includes(id) })),
    transitions: edges.map(([from,to,symbol]) => ({ from,to,symbol })) };
}
function evenEven(): GraphMachine {
  // bit 0 = parity of a, bit 1 = parity of b.
  const machine = graph(4, [0], Array.from({length:4},(_,id): [number,number,string][] => [[id,id^1,'a'],[id,id^2,'b']]).flat());
  for (const state of machine.states) {
    state.x = 600 + (state.id & 1) * 288;
    state.y = 312 + (state.id >> 1) * 288;
  }
  return machine;
}
const evenEvenExample: GraphExample = { name:'EVEN-EVEN', description:'Even numbers of both a and b, in any order, including Λ.', word:'abba', create:evenEven };
export function graphExamples(rules: GraphRules): GraphExample[] {
  const items: GraphExample[] = rules.kind === 'fa' ? [
    evenEvenExample,
    { name: 'Ends in a', description: 'All words over a,b ending in a.', word: 'aba', create: rules.example },
    { name: 'Even number of a symbols', description: 'Parity, including the null word.', word: 'abba', create: () => graph(2,[0],[[0,1,'a'],[1,0,'a'],[0,0,'b'],[1,1,'b']]) },
    { name: 'Contains aa', description: 'Three states track the substring aa.', word: 'baab', create: () => graph(3,[2],[[0,1,'a'],[0,0,'b'],[1,2,'a'],[1,0,'b'],[2,2,'a'],[2,2,'b']]) },
    { name: 'Exactly ab', description: 'Includes a black-hole state.', word: 'ab', create: () => graph(4,[2],[[0,1,'a'],[0,3,'b'],[1,3,'a'],[1,2,'b'],[2,3,'a'],[2,3,'b'],[3,3,'a'],[3,3,'b']]) }
  ] : [
    evenEvenExample,
    { name: 'Ends in ab', description: 'Null transition followed by a word-labeled edge.', word: 'aab', create: rules.example },
    { name: 'Repeating ab pairs', description: 'A single state with an ab loop.', word: 'abab', create: () => graph(1,[0],[[0,0,'ab']]) },
    { name: 'Null word or a', description: 'Two parallel alternatives, including Λ.', word: '', create: () => graph(2,[1],[[0,1,''],[0,1,'a']]) },
    { name: 'Multiple starts', description: 'Accept a or bb using separate starting states.', word: 'bb', create: () => graph(3,[2],[[0,2,'a'],[1,2,'bb']],[0,1]) }
  ];
  return items.map(e => ({ ...e, create: () => centerExample(e.create()) }));
}
