import { createGraphWorkspace } from '../../components/graph/graph-workspace.ts';
import { faRules, targetFor, setTransition, completeWithSink } from './model.ts';

export const FiniteAutomata = createGraphWorkspace('FiniteAutomata', faRules, { targetFor, setTransition, completeWithSink });
