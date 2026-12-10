import type { State } from '../graph/model.ts';
const digits = '₀₁₂₃₄₅₆₇₈₉';
export function instructionName<T extends State & {operation: string}>(state: T, states: readonly T[]): string {
  if (['START', 'ACCEPT', 'REJECT'].includes(state.operation)) return state.operation;
  const index = states.filter(s => s.operation === state.operation && s.id <= state.id).length;
  return state.operation + String(index).split('').map(n => digits[Number(n)]).join('');
}
