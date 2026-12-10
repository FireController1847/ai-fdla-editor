import { array, envelope, text } from '../../components/workspace/document.ts';
import { decodeInstructionGraph } from '../../components/machines/machine-document.ts';
import { OPERATIONS, parseInstruction, sync, type TuringState, type TuringMachineModel } from './model.ts';

export interface TuringDocument { format: 'fdla-editor.workspace'; version: 1; kind: 'tm'; machine: TuringMachineModel; excluded: string[] }
export function decodeTuring(value: unknown): TuringDocument {
  const d = envelope(value, 'tm');
  const machine = decodeInstructionGraph(d.machine, (raw, state): TuringState => {
    const operation = OPERATIONS.find(op => op === raw.operation);
    if (!operation) throw new Error('Invalid Turing Machine state type.');
    return { ...state, operation };
  }, 7);
  if (machine.transitions.some(t => !parseInstruction(t.symbol))) throw new Error('Invalid read/write/move instruction.');
  sync(machine);
  const excluded = [...new Set(array(d.excluded, 65536).map(s => text(s, 2)))].filter(s => machine.alphabet.includes(s));
  return { format: 'fdla-editor.workspace', version: 1, kind: 'tm', machine, excluded };
}
