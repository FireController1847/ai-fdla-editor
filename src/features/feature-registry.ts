import type { Component } from 'vue';
import { featureDefinitions, type FeatureId } from './feature-definitions.ts';
import { RegularExpression } from './regular-expression/regular-expression.ts';
import { FiniteAutomata } from './finite-automata/finite-automata.ts';
import { TransitionGraph } from './transition-graph/transition-graph.ts';
import { ContextFreeGrammar } from './context-free-grammar/context-free-grammar.ts';
import { PushdownAutomata } from './pushdown-automata/pushdown-automata.ts';
import { PostMachine } from './post-machine/post-machine.ts';
import { TuringMachine } from './turing-machine/turing-machine.ts';

const components: Record<FeatureId, Component> = {
  'regular-expression': RegularExpression,
  'finite-automata': FiniteAutomata,
  'transition-graph': TransitionGraph,
  'context-free-grammar': ContextFreeGrammar,
  'pushdown-automata': PushdownAutomata,
  'post-machine': PostMachine,
  'turing-machine': TuringMachine,
};

export const features = featureDefinitions.map(definition => ({
  ...definition,
  component: components[definition.id]
}));
