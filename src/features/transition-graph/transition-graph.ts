import { createGraphWorkspace } from '../../components/graph/graph-workspace.ts';
import { tgRules } from './model.ts';

export const TransitionGraph = createGraphWorkspace('TransitionGraph', tgRules);
