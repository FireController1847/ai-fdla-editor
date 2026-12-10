import { instructionName } from '../../components/machines/instruction-name.ts';
import { centerExample, addState, removeState, type GraphMachine, type GraphDiagnostic, type State, type Point, type Transition } from '../../components/graph/model.ts';

export type Mode = 'pda' | 'dpda' | '2pda';
export type Operation = 'START' | 'READ' | 'POP' | 'PUSH' | 'ACCEPT' | 'REJECT';
export const OPERATIONS: readonly Operation[] = ['START', 'READ', 'POP', 'PUSH', 'ACCEPT', 'REJECT'];
export const BLANK = 'Δ';
export interface PdaState extends State { operation: Operation; stack: 1 | 2; symbol: string }
export interface PdaMachine extends GraphMachine { states: PdaState[] }
export function emptyPda(): PdaMachine { return { alphabet: [], states: [], starts: [], transitions: [], nextId: 0 }; }
export const isSymbol = (s: string): boolean => /^[\p{L}\p{N}]$/u.test(s) && !['Λ', 'ʌ', BLANK].includes(s);
export const halt = (op: Operation): boolean => op === 'ACCEPT' || op === 'REJECT';
export const branching = (op: Operation): boolean => op === 'READ' || op === 'POP';
export function sync(machine: PdaMachine): void {
  machine.starts = machine.states.filter(s => s.operation === 'START').map(s => s.id);
  for (const state of machine.states) state.final = state.operation === 'ACCEPT';
  const read = new Set(machine.states.filter(s => s.operation === 'READ').map(s => s.id));
  machine.alphabet = [...new Set(machine.transitions.filter(t => read.has(t.from) && isSymbol(t.symbol)).map(t => t.symbol))].sort();
}
export function stackAlphabet(machine: PdaMachine): string[] {
  const pop = new Set(machine.states.filter(s => s.operation === 'POP').map(s => s.id));
  return [...new Set([...machine.states.filter(s => s.operation === 'PUSH').map(s => s.symbol),
    ...machine.transitions.filter(t => pop.has(t.from)).map(t => t.symbol)].filter(isSymbol))].sort();
}
export function place(machine: PdaMachine, point: Point, operation: Operation): PdaState | null {
  if (operation === 'START' && machine.states.some(s => s.operation === 'START')) return null;
  const state = addState(machine, point, operation === 'ACCEPT');
  if (!state) return null;
  const instruction = Object.assign(state, { operation, stack: 1 as const, symbol: 'X' });
  sync(machine);
  return instruction;
}
export function deleteNode(machine: PdaMachine, id: number): void { removeState(machine, id); sync(machine); }
export function normalizeLabel(value: string): string { return ['Λ', 'ʌ', '□', BLANK, ''].includes(value) ? BLANK : value; }
function edgeIssue(machine: PdaMachine, mode: Mode, edge: Transition): string {
  const from = machine.states.find(s => s.id === edge.from), to = machine.states.find(s => s.id === edge.to);
  if (!from || !to) return 'Missing endpoint.';
  if (to.operation === 'START') return 'START cannot have incoming transitions.';
  if (halt(from.operation)) return 'Halt states cannot have outgoing transitions.';
  if (branching(from.operation) ? edge.symbol !== BLANK && !isSymbol(edge.symbol) : edge.symbol !== '') return 'Label must match the source operation.';
  return '';
}
export function connect(machine: PdaMachine, mode: Mode, from: number, to: number, input: string): string {
  const source = machine.states.find(s => s.id === from);
  if (!source) return 'Select a source state.';
  const symbol = branching(source.operation) ? normalizeLabel(input) : '';
  const edge = { from, to, symbol };
  const error = edgeIssue(machine, mode, edge);
  if (error) return error;
  const outgoing = machine.transitions.filter(t => t.from === from);
  if (outgoing.some(t => t.to === to && t.symbol === symbol)) return 'Transition already exists.';
  if (source.operation === 'PUSH' && outgoing.length) return 'PUSH has exactly one exit.';
  if (mode === 'dpda' && outgoing.some(t => t.symbol === symbol)) return 'DPDA cannot choose between exits for the same symbol.';
  machine.transitions.push(edge); sync(machine); return '';
}
export function diagnostics(machine: PdaMachine, mode: Mode): GraphDiagnostic[] {
  const issues: GraphDiagnostic[] = [];
  if (machine.states.filter(s => s.operation === 'START').length !== 1) issues.push({ message: 'Exactly one START is required.' });
  for (const s of machine.states) {
    const outgoing = machine.transitions.filter(t => t.from === s.id);
    const problem = (message: string) => issues.push({ message: instructionName(s, machine.states) + ' · ' + message, target: { kind: 'state', id: s.id } });
    if (s.operation === 'PUSH' && !isSymbol(s.symbol)) problem('PUSH needs one stack character.');
    if (s.operation === 'PUSH' && outgoing.length !== 1) problem('PUSH needs exactly one exit.');
    if (s.operation === 'START' && !outgoing.length) problem('START needs an exit.');
    if (mode === 'dpda' && new Set(outgoing.map(t => t.symbol)).size !== outgoing.length) problem('Multiple exits for the same symbol.');
    if (mode !== '2pda' && s.stack !== 1) problem('Only stack 1 is available.');
  }
  for (const edge of machine.transitions) {
    const message = edgeIssue(machine, mode, edge);
    if (message) issues.push({ message, target: { kind: 'edge', from: edge.from, to: edge.to } });
  }
  return issues;
}
export interface Configuration { state: number; offset: number; stacks: [string[], string[]]; previous: number; action: string }
export interface PdaResult { status: 'accepted' | 'rejected' | 'unknown' | 'invalid'; message: string; path: Configuration[] }
const MAX_CONFIGURATIONS = 12000, MAX_STACK = 128, MAX_WORK = 100000;
export const MAX_MANUAL_STEPS = MAX_CONFIGURATIONS;
export const inputSymbols = (input: string): string[] => Array.from(['Λ', 'ʌ', BLANK].includes(input) ? '' : input);
export interface PdaChoices {
  status: 'ready' | 'accepted' | 'rejected' | 'unknown' | 'invalid';
  message: string;
  choices: Configuration[];
}
export function initialize(machine: PdaMachine, mode: Mode, input: string): PdaChoices {
  if (diagnostics(machine, mode).length) return { status:'invalid', message:'Check the graph before testing.', choices:[] };
  const word = inputSymbols(input);
  if (word.length > 128) return { status:'unknown', message:'Input exceeds 128 symbols.', choices:[] };
  const outside = word.find(s => !machine.alphabet.includes(s));
  if (outside !== undefined) return { status:'rejected', message:'Outside input alphabet: ' + outside, choices:[] };
  const start = machine.states.find(s => s.operation === 'START')!;
  return { status:'ready', message:'Ready to step.', choices:[{state:start.id,offset:0,stacks:[[],[]],previous:-1,action:'Initial configuration'}] };
}
// The operation is applied once, then all matching exits receive the same
// immutable result. Automatic search and manual stepping share this kernel.
function expand(node: PdaState, c: Configuration, word: readonly string[], outgoing: readonly Transition[], previous: number): PdaChoices {
  if (node.operation === 'ACCEPT') return c.offset === word.length
    ? {status:'accepted',message:'Accepted — this path consumed the input.',choices:[]}
    : {status:'rejected',message:'This path reached ACCEPT with unread input.',choices:[]};
  if (node.operation === 'REJECT') return {status:'rejected',message:'This path reached REJECT.',choices:[]};
  const stacks: [string[],string[]] = [c.stacks[0].slice(),c.stacks[1].slice()];
  const stack = stacks[node.stack-1];
  let offset=c.offset,label='',action:string=node.operation;
  switch(node.operation) {
    case 'READ': label=word[offset]??BLANK; if(offset<word.length)offset++; action+=' '+label; break;
    case 'POP': label=stack.shift()??BLANK; action+=' '+label+' (stack '+node.stack+')'; break;
    case 'PUSH': stack.unshift(node.symbol); action+=' '+node.symbol+' (stack '+node.stack+')'; break;
  }
  const matches=outgoing.filter(t=>t.symbol===label);
  if(!matches.length)return {status:'rejected',message:'This path has no matching exit for '+action+'.',choices:[]};
  if(stacks.some(s=>s.length>MAX_STACK))return {status:'unknown',message:'Stack limit reached; this path is undetermined.',choices:[]};
  return {status:'ready',message:matches.length>1?'Choose one of '+matches.length+' matching exits.':'Ready to step.',
    choices:matches.map(t=>({state:t.to,offset,stacks,previous,action}))};
}
export function nextConfigurations(machine: PdaMachine, input: string, current: Configuration, index: number): PdaChoices {
  const node=machine.states.find(s=>s.id===current.state);
  if(!node)return {status:'invalid',message:'State no longer exists.',choices:[]};
  const next=expand(node,current,inputSymbols(input),machine.transitions.filter(t=>t.from===node.id),index);
  if(next.status==='ready' && index>=MAX_MANUAL_STEPS-1)return {status:'unknown',message:'Manual step limit reached; this path is undetermined.',choices:[]};
  return next;
}
export function simulate(machine: PdaMachine, mode: Mode, input: string): PdaResult {
  const initial = initialize(machine,mode,input);
  if(initial.status!=='ready') return {status:initial.status,message:initial.message,path:[]};
  const word=inputSymbols(input);
  const states = new Map(machine.states.map(s => [s.id, s]));
  const edges = new Map<number, Transition[]>();
  for (const t of machine.transitions) { const list = edges.get(t.from) ?? []; list.push(t); edges.set(t.from, list); }
  const queue: Configuration[] = [], seen = new Set<string>();
  let limited = false, dead = -1, work = 0;
  function enqueue(c: Configuration) {
    const key = JSON.stringify([c.state, c.offset, c.stacks]);
    if (seen.has(key)) return;
    if (queue.length >= MAX_CONFIGURATIONS || c.stacks.some(s => s.length > MAX_STACK)) { limited = true; return; }
    seen.add(key); queue.push(c);
  }
  enqueue(initial.choices[0]);
  function path(index: number): Configuration[] {
    const result: Configuration[] = [];
    for (let at = index; at !== -1; at = queue[at].previous) result.push(queue[at]);
    return result.reverse();
  }
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i], node = states.get(c.state)!;
    const next=expand(node,c,word,edges.get(node.id)??[],i);
    if(next.status==='accepted') return {status:'accepted',message:'Accepted',path:path(i)};
    if(next.status==='unknown') limited=true;
    if(next.status!=='ready') {dead=i;continue;}
    for(const candidate of next.choices) {
      if(++work>MAX_WORK){limited=true;break;}
      enqueue(candidate);
    }
    if (work > MAX_WORK) break;
  }
  return { status: limited ? 'unknown' : 'rejected', message: limited ? 'Search limit reached; result undetermined.' : 'No accepting path.', path: dead >= 0 ? path(dead) : [] };
}

export function examplePda(mode: Mode): PdaMachine {
  const machine = emptyPda();
  const specs: [Operation, number, number][] = [
    ['START', 288, 240], ['READ', 504, 240], ['PUSH', 504, 96],
    ['POP', 744, 240], ['READ', 984, 240], ['POP', 984, 480], ['ACCEPT', 1200, 480]
  ];
  for (const [op, x, y] of specs) place(machine, { x, y }, op);
  for (const [from, to, label] of [[0,1,''],[1,2,'a'],[2,1,''],[1,3,'b'],[3,4,'X'],[4,3,'b'],[1,5,BLANK],[4,5,BLANK],[5,6,BLANK]] as [number,number,string][]) connect(machine, mode, from, to, label);
  return centerExample(machine);
}
