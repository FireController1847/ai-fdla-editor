// Browser-neutral metadata. Each app owns its independent semantic version.
export type FeatureId = 'regular-expression' | 'finite-automata' | 'transition-graph' | 'context-free-grammar' | 'pushdown-automata' | 'post-machine' | 'turing-machine';
export type FeatureVersion = `${number}.${number}.${number}`;

export interface FeatureDefinition {
  readonly id: FeatureId;
  readonly label: string;
  readonly version: FeatureVersion;
}

export const featureDefinitions: readonly FeatureDefinition[] = [
  { id: 'regular-expression', label: 'Regular Expression', version: '0.4.0' },
  { id: 'finite-automata', label: 'Finite Automata', version: '0.14.1' },
  { id: 'transition-graph', label: 'Transition Graph', version: '0.7.1' },
  { id: 'context-free-grammar', label: 'Context-Free Grammar', version: '0.6.2' },
  { id: 'pushdown-automata', label: 'Pushdown Automata', version: '0.5.1' },
  { id: 'post-machine', label: 'Post Machine', version: '0.4.1' },
  { id: 'turing-machine', label: 'Turing Machine', version: '0.3.1' },
];
