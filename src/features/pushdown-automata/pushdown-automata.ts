import { computed, defineComponent, h, ref, watch, type VNode } from 'vue';
import { instructionName } from '../../components/machines/instruction-name.ts';
import { decodePda, type PdaDocument } from '../../components/machines/machine-document.ts';
import { pdaExamples } from './examples.ts';
import type { NodeShape } from '../../components/graph/node-shape.ts';
import { GraphCanvas, type ContextAction, type Selection, type Tool } from '../../components/graph/graph-canvas.ts';
import { freePosition, removeEdge, snap, type GraphDiagnostic, type Point, type State } from '../../components/graph/model.ts';
import { tapeStrip } from '../../components/machines/tape-strip.ts';
import { WorkspaceDialog } from '../../components/workspace/workspace-dialog.ts';
import { useDraft } from '../../components/workspace/use-draft.ts';
import { downloadDocument } from '../../components/workspace/document.ts';
import { PopupDialog } from '../../components/popup-dialog.ts';
import { BLANK, OPERATIONS, branching, connect, deleteNode, diagnostics, emptyPda, examplePda, halt, place, simulate, stackAlphabet, sync, initialize, nextConfigurations,
  type Mode, type Operation, type PdaMachine, type PdaState, type Configuration } from './model.ts';
import '../../components/graph/graph.css';
import './pushdown-automata.css';

const modes: { id: Mode; label: string }[] = [
  { id: 'pda', label: 'PDA' }, { id: 'dpda', label: 'DPDA' }, { id: '2pda', label: 'Two-stack PDA' }
];
export const PushdownAutomata = defineComponent({
  name: 'PushdownAutomata',
  setup() {
    const mode = ref<Mode>('pda');
    const machine = ref(examplePda('pda'));
    const drafts = ref<Record<Mode, PdaMachine>>({ pda: machine.value, dpda: examplePda('dpda'), '2pda': examplePda('2pda') });
    const tool = ref<Tool>('select');
    const operation = ref<Operation>('READ');
    const selected = ref<Selection>(null);
    const source = ref<number | null>(null);
    const branchLabel = ref('a');
    const message = ref('');
    const word = ref('aabb');
    const step = ref(0);
    const focus = ref<Point | null>(null);
    const leftCollapsed = ref(false), rightCollapsed = ref(false);
    const popup = ref<'properties' | 'validation' | 'table' | 'trace' | 'new' | 'example' | 'load' | null>(null);
    const issues = computed(() => diagnostics(machine.value, mode.value));
    const manual = ref(false);
    const manualEnabled = computed(() => mode.value !== 'dpda' && manual.value);
    const manualHistory = ref<Configuration[]>([]);
    const initial = computed(() => initialize(machine.value, mode.value, word.value));
    const autoResult = computed(() => simulate(machine.value, mode.value, word.value));
    const manualCurrent = computed(() => manualHistory.value.at(-1));
    const manualNext = computed(() => manualCurrent.value
      ? nextConfigurations(machine.value, word.value, manualCurrent.value, manualHistory.value.length - 1)
      : initial.value);
    function resetManual() { manualHistory.value = initial.value.status === 'ready' ? initial.value.choices.slice() : []; }
    watch([machine, mode, word, manualEnabled], () => { step.value = 0; resetManual(); }, { deep: true, immediate: true });
    const result = computed(() => manualEnabled.value
      ? { status: manualNext.value.status, message: manualNext.value.message, path: manualHistory.value }
      : autoResult.value);
    const cursor = computed(() => manualEnabled.value ? Math.max(0, manualHistory.value.length - 1) : step.value);
    const current = computed(() => result.value.path[cursor.value]);
    function follow(index: number) {
      if (!manualEnabled.value || !manualCurrent.value) return;
      const choice = manualNext.value.choices[index];
      if (manualNext.value.status === 'ready' && choice) manualHistory.value.push(choice);
    }
    function rewind() {
      if (manualEnabled.value) { if (manualHistory.value.length > 1) manualHistory.value.pop(); }
      else if (step.value > 0) step.value--;
    }
    function resetTrace() { if (manualEnabled.value) resetManual(); else step.value = 0; }
    function advanceTrace() {
      if (manualEnabled.value) { if (manualNext.value.choices.length === 1) follow(0); }
      else if (step.value < result.value.path.length - 1) step.value++;
    }
    const selectedState = computed(() => {
      const s = selected.value;
      return s?.kind === 'state' ? machine.value.states.find(n => n.id === s.id) : undefined;
    });
    const selectedEdge = computed(() => {
      const s = selected.value;
      return s?.kind === 'edge' ? machine.value.transitions.filter(t => t.from === s.from && t.to === s.to) : [];
    });
    const sourceState = computed(() => machine.value.states.find(s => s.id === source.value));
    const nameFor = (id: number) => {
      const node = machine.value.states.find(s => s.id === id);
      return node ? instructionName(node,machine.value.states) : '—';
    };
    const button = (label: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
      h('button', { class: 'graph-button', type: 'button', disabled, onClick: action, ...extra }, label);
    const card = (title: string, children: (VNode | null)[]) => h('section', { class: 'graph-card' }, [h('h3', title), ...children]);
    function choose(value: Tool) { tool.value = value; source.value = null; message.value = ''; }
    function install(next: PdaMachine) { machine.value = next; drafts.value[mode.value] = next; selected.value = null; focus.value = null; choose('select'); step.value = 0; }
    function switchMode(value: Mode) {
      if (value === mode.value) return;
      drafts.value[mode.value] = machine.value;
      mode.value = value;
      install(drafts.value[value]);
    }
    function encode() { return decodePda({format:'fdla-editor.workspace',version:1,kind:'pda',active:mode.value,variants:drafts.value}); }
    function hydrate(value: PdaDocument) { drafts.value=value.variants; mode.value=value.active; install(value.variants[value.active]); }
    const draft = useDraft('pushdown-automata', ()=>[mode.value,drafts.value], encode, decodePda, hydrate);
    function saveFile() { try { downloadDocument(encode(), 'pushdown-automata.json'); message.value='JSON export requested.'; } catch(e) { message.value=e instanceof Error?e.message:String(e); } }
    function add(point: Point) {
      const state = place(machine.value, point, operation.value);
      if (!state) { message.value = 'Choose an open position; only one START and up to 64 states are allowed.'; return; }
      selected.value = { kind: 'state', id: state.id };
      message.value = '';
    }
    function onState(id: number) {
      if (tool.value !== 'connect') { selected.value = { kind: 'state', id }; return; }
      if (source.value === null) {
        const state = machine.value.states.find(s => s.id === id);
        if (!state || halt(state.operation)) { message.value = 'Halt states have no exits.'; return; }
        source.value = id;
        selected.value = { kind: 'state', id };
        return;
      }
      const from = source.value;
      message.value = connect(machine.value, mode.value, from, id, branchLabel.value);
      if (!message.value) { selected.value = { kind: 'edge', from, to: id }; source.value = null; rightCollapsed.value = false; }
    }
    function onEdge(from: number, to: number) { choose('select'); selected.value = { kind: 'edge', from, to }; rightCollapsed.value = false; }
    function onBackground(point: Point) {
      if (tool.value === 'state') add(point);
      else { selected.value = null; source.value = null; message.value = ''; }
    }
    function move(id: number, point: Point) {
      const state = machine.value.states.find(s => s.id === id), position = snap(point);
      if (state && freePosition(machine.value, position, id)) Object.assign(state, position);
    }
    function removeSelection() {
      const s = selected.value;
      if (s?.kind === 'state') deleteNode(machine.value, s.id);
      else if (s?.kind === 'edge') { removeEdge(machine.value, s.from, s.to); sync(machine.value); }
      selected.value = null; source.value = null;
      if (popup.value === 'properties') popup.value = null;
    }
    function onContext(action: ContextAction) {
      choose('select');
      if (action.kind === 'add') add(action.point);
      else if (action.kind === 'delete') { selected.value = action.target; removeSelection(); }
      else if (action.kind === 'remove-symbol') {
        removeEdge(machine.value, action.from, action.to, action.symbol); sync(machine.value);
        if (!machine.value.transitions.some(t => t.from === action.from && t.to === action.to)) selected.value = null;
      }
    }
    function showProperties(target: NonNullable<Selection>) { choose('select'); selected.value = target; popup.value = 'properties'; }
    function setOperation(state: PdaState, value: Operation) {
      if (value === 'START' && machine.value.states.some(s => s.id !== state.id && s.operation === 'START')) { message.value = 'Only one START is allowed.'; return; }
      state.operation = value; sync(machine.value);
      message.value = '';
    }
    function label(state: State) { const node=machine.value.states.find(s=>s.id===state.id); return node ? instructionName(node,machine.value.states) : state.name; }
    function shape(state: State): NodeShape {
      const op = machine.value.states.find(s => s.id === state.id)?.operation;
      return op === 'PUSH' ? 'rectangle' : op === 'READ' || op === 'POP' ? 'diamond' : 'oval';
    }
    function subtitle(state: State) {
      const node = machine.value.states.find(s => s.id === state.id);
      if (!node || node.operation === 'START' || halt(node.operation)) return '';
      if (node.operation === 'PUSH') return node.symbol + (mode.value === '2pda' ? ' · S' + node.stack : '');
      if (node.operation === 'POP' && mode.value === '2pda') return 'S' + node.stack;
      return '';
    }
    function locate(issue: GraphDiagnostic) {
      const target = issue.target;
      if (!target) return;
      choose('select'); selected.value = target; rightCollapsed.value = false;
      const a = machine.value.states.find(s => s.id === (target.kind === 'state' ? target.id : target.from));
      const b = target.kind === 'edge' ? machine.value.states.find(s => s.id === target.to) : a;
      if (a && b) focus.value = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      popup.value = null;
    }
    function selectOperation(value: Operation, change: (value: Operation) => void, aria: string) {
      return h('select', { class: 'graph-input', value, 'aria-label': aria, onChange: (e: Event) => change((e.target as HTMLSelectElement).value as Operation) },
        OPERATIONS.map(op => h('option', { key: op, value: op }, op)));
    }
    function properties(): (VNode | null)[] {
      const state = selectedState.value;
      if (state) return [
        h('p', { class: 'graph-muted' }, nameFor(state.id)),
        h('label', 'Operation'),
        selectOperation(state.operation, op => setOperation(state, op), 'State operation'),
        mode.value === '2pda' && (state.operation === 'PUSH' || state.operation === 'POP') ? h('select', { class: 'graph-input', value: String(state.stack), 'aria-label': 'Stack',
          onChange: (e: Event) => { state.stack = Number((e.target as HTMLSelectElement).value) as 1 | 2; } }, [h('option', { value: '1' }, 'Stack 1'), h('option', { value: '2' }, 'Stack 2')]) : null,
        state.operation === 'PUSH' ? h('label', 'Stack character') : null,
        state.operation === 'PUSH' ? h('input', { class: 'graph-input', value: state.symbol, maxlength: 2, spellcheck: false, 'aria-label': 'Push character',
          onInput: (e: Event) => { state.symbol = (e.target as HTMLInputElement).value; sync(machine.value); } }) : null,
        button('Delete state', removeSelection, false, { class: 'graph-button graph-danger' })
      ];
      const edge = selected.value;
      if (edge?.kind === 'edge') return [
        h('p', { class: 'graph-muted' }, nameFor(edge.from) + ' → ' + nameFor(edge.to)),
        ...selectedEdge.value.map(t => h('div', { class: 'graph-inline', key: t.symbol }, [
          branching(machine.value.states.find(s => s.id === t.from)?.operation ?? 'START') ?
            h('input', { class: 'graph-input', value: t.symbol, maxlength: 2, 'aria-label': 'Branch label',
              onChange: (event: Event) => {
                const input = event.target as HTMLInputElement;
                const old = machine.value.transitions;
                machine.value.transitions = old.filter(item => item !== t);
                const error = connect(machine.value, mode.value, t.from, t.to, input.value);
                if (error) { machine.value.transitions = old; sync(machine.value); input.value = t.symbol; }
                message.value = error;
              }, onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); } })
            : h('span', { class: 'graph-grow' }, t.symbol || 'Unconditional'),
          button('×', () => { removeEdge(machine.value, t.from, t.to, t.symbol); sync(machine.value); if (!selectedEdge.value.length) { selected.value = null; if (popup.value === 'properties') popup.value = null; } }, false, { title: 'Remove branch', 'aria-label': 'Remove branch' })
        ])),
        button('Delete connection', removeSelection, false, { class: 'graph-button graph-danger' })
      ];
      return [h('p', { class: 'graph-muted' }, 'Select a state or transition.')];
    }
    function tape() {
      const input = Array.from(['Λ', 'ʌ', BLANK].includes(word.value) ? '' : word.value);
      const offset = current.value?.offset ?? 0;
      const begin = Math.max(0, offset - 3), end = Math.min(input.length + 1, offset + 5);
      const symbols = Array.from({ length: Math.max(1, end - begin) }, (_, i) => input[begin + i] ?? BLANK);
      return tapeStrip(symbols, offset - begin, 'Input tape');
    }
    function stackView(index: 0 | 1) {
      const contents = current.value?.stacks[index] ?? [];
      return h('div', { class: 'pda-stack-view' }, [
        h('span', { class: 'graph-muted' }, 'Stack ' + (index + 1) + ' · top first'),
        tapeStrip(contents.length ? contents : [BLANK], 0, 'Stack ' + (index + 1) + ', top first')
      ]);
    }
    function testCard() {
      const tested = result.value, path = tested.path;
      return card('Test word', [
        h('input', { class: 'graph-input', value: word.value, maxlength: 256, placeholder: 'Λ', 'aria-label': 'Test word',
          onInput: (e: Event) => { word.value = (e.target as HTMLInputElement).value; } }),
        mode.value !== 'dpda' ? h('label', { class: 'pda-branch-input' }, [
          h('span', { class: 'graph-muted' }, 'Execution mode'),
          h('select', { class: 'graph-input', value: manualEnabled.value ? 'manual' : 'auto', 'aria-label': 'Execution mode',
            onChange: (e: Event) => { manual.value = (e.target as HTMLSelectElement).value === 'manual'; } },
            [h('option', { value: 'auto' }, 'Automatic search'), h('option', { value: 'manual' }, 'Manual choices')])
        ]) : null,
        h('p', { role: 'status', class: ['graph-test-status', tested.status === 'accepted' ? 'graph-valid' : tested.status === 'unknown' || tested.status === 'ready' ? 'graph-muted' : 'graph-warning'] }, tested.message),
        h('p', { class: 'graph-muted' }, path.length ? 'Step ' + cursor.value + (manualEnabled.value ? '' : ' / ' + (path.length - 1)) + ' · ' + nameFor(current.value?.state ?? -1) : 'No trace available'),
        h('div', { class: 'graph-trace-controls' }, [
          button('↺', resetTrace, cursor.value === 0, { title: 'Reset trace', 'aria-label': 'Reset trace' }),
          button('←', rewind, cursor.value === 0, { title: 'Previous step', 'aria-label': 'Previous step' }),
          button('→', advanceTrace, !path.length || (manualEnabled.value ? manualNext.value.choices.length !== 1 : cursor.value >= path.length - 1), { title: 'Next step', 'aria-label': 'Next step' })
        ]),
        h('p', { class: 'graph-muted' }, current.value?.action ?? 'Input tape'),
        tape(), stackView(0), mode.value === '2pda' ? stackView(1) : null,
        manualEnabled.value && manualNext.value.choices.length > 1 && path.length ? h('div', { class: 'pda-choices' }, [
          h('strong', 'Choose next instruction'),
          h('p', { class: 'graph-muted' }, 'Only exits matching the current operation are shown.'),
          ...manualNext.value.choices.map((choice, i) => button(choice.action + ' → ' + nameFor(choice.state) + ' · ' + (i+1), () => follow(i), false, { key:i, class:'graph-button pda-choice' }))
        ]) : null,
        manualEnabled.value ? h('p', { class: 'graph-muted' }, 'Manual results describe this path only. Backtrack to try another exit, or use automatic search to test membership.') : null,
        button('Trace table', () => { popup.value = 'trace'; }, !path.length)
      ]);
    }
    function table(trace = false) {
      const headings = trace ? ['Step', 'State', 'Action', 'Unread tape', 'Stack 1', ...(mode.value === '2pda' ? ['Stack 2'] : [])] : ['Source', 'Branch', 'Destination'];
      const input = Array.from(['Λ','ʌ', BLANK].includes(word.value) ? '' : word.value);
      const rows = trace ? result.value.path.map((c, i) => [String(i), nameFor(c.state), c.action, input.slice(c.offset).join('') || BLANK, c.stacks[0].join('') || BLANK, ...(mode.value === '2pda' ? [c.stacks[1].join('') || BLANK] : [])])
        : machine.value.transitions.map(t => [nameFor(t.from), t.symbol || '—', nameFor(t.to)]);
      return h('div', { class: 'graph-table-scroll' }, [h('table', { class: 'graph-table' }, [
        h('thead', [h('tr', headings.map(s => h('th', { scope: 'col' }, s)))]),
        h('tbody', rows.map((row, i) => h('tr', { key: i }, row.map(s => h('td', s)))))
      ])]);
    }
    function dialog() {
      const p = popup.value;
      if (!p) return null;
      if (p === 'new' || p === 'example' || p === 'load') return h(WorkspaceDialog, { action:p, headingId:'pda-workspace-dialog', examples:pdaExamples(mode.value), decode:decodePda, onNew:()=>install(emptyPda()), onExample:(i:number)=>{const e=pdaExamples(mode.value)[i]; install(e.create(mode.value)); word.value=e.word; }, onLoad:(value:object)=>hydrate(value as PdaDocument), onClose:()=>{popup.value=null;} });
      const title = { properties: 'Instruction properties', validation: 'Graph validation', table: 'Transition table', trace: 'Trace table' }[p];
      return h(PopupDialog, { title, headingId: 'pda-dialog', width: p === 'table' || p === 'trace' ? 900 : 440, onClose: () => { popup.value = null; } }, {
        default: () => h('div', { class: 'graph-dialog-body' }, p === 'properties' ? [...properties(), message.value ? h('p', { class: 'graph-warning' }, message.value) : null] : p === 'table' || p === 'trace' ? [table(p === 'trace')] :
          (issues.value.length ? issues.value.map((issue, i) => h('div', { class: 'graph-issue-row', key: i }, [h('span', issue.message), issue.target ? button('Locate', () => locate(issue)) : null])) : [h('p', { class: 'graph-valid' }, 'All structural checks pass.')]))

      });
    }

    return () => !draft.ready.value ? h('p', {role:'status'}, 'Restoring local workspace…') : h('div', { class: 'pda-app' }, [
      h('div', { class: 'pda-variants', role: 'group', 'aria-label': 'PDA variant' }, modes.map(item => button(item.label, () => switchMode(item.id), false, { key: item.id, 'aria-pressed': mode.value === item.id, class: ['graph-button', mode.value === item.id && 'graph-tool-active'] }))),
      h('div', { class: ['graph-workspace', leftCollapsed.value && 'graph-left-collapsed', rightCollapsed.value && 'graph-right-collapsed'] }, [
        h('aside', { class: 'graph-sidebar graph-left', inert: leftCollapsed.value, 'aria-hidden': leftCollapsed.value }, [
          card('Tools', [
            button('↖ Select / move', () => choose('select'), false, { class: ['graph-button', tool.value === 'select' && 'graph-tool-active'] }),
            button('○ Add instruction', () => choose('state'), false, { class: ['graph-button', tool.value === 'state' && 'graph-tool-active'] }),
            selectOperation(operation.value, value => { operation.value = value; choose('state'); }, 'Instruction to place'),
            button('→ Connect', () => choose('connect'), false, { class: ['graph-button', tool.value === 'connect' && 'graph-tool-active'] }),
            tool.value === 'connect' ? h('p', { class: 'graph-muted' }, source.value === null ? 'Select source.' : 'Select destination.') : null,
            tool.value === 'connect' && sourceState.value && branching(sourceState.value.operation) ? h('div', { class: 'pda-branch-input' }, [
              h('label', 'Branch symbol (Δ = blank)'),
              h('input', { class: 'graph-input', value: branchLabel.value, maxlength: 2, 'aria-label': 'Branch symbol', onInput: (e: Event) => { branchLabel.value = (e.target as HTMLInputElement).value; } }),
              button('Δ Blank', () => { branchLabel.value = BLANK; })
            ]) : null
          ]),
          card('Workspace', [button('New', () => { popup.value = 'new'; }), button('Save',saveFile), button('Load',()=>{popup.value='load';}), button('Example', () => { popup.value = 'example'; }), h('p',{role:'status',class:draft.status.value==='error'?'graph-warning':'graph-muted'},draft.status.value==='error'?draft.error.value:draft.status.value==='saving'?'Saving locally…':'✓ Saved locally')])
        ]),
        h('div', { class: 'graph-center' }, [
          h('div', { class: 'graph-canvas-header' }, [
            h('strong', 'Graph'),
            h('div', { class: 'graph-sidebar-controls' }, [
              button(issues.value.length ? '⚠ Check graph' : '✓ Valid', () => { popup.value = 'validation'; }, false, { class: ['graph-button', issues.value.length ? 'graph-warning' : 'graph-valid'] }),
              button('Table', () => { popup.value = 'table'; }),
              button(leftCollapsed.value ? 'Show tools' : 'Hide tools', () => { leftCollapsed.value = !leftCollapsed.value; }),
              button(rightCollapsed.value ? 'Show details' : 'Hide details', () => { rightCollapsed.value = !rightCollapsed.value; })
            ])
          ]),
          h(GraphCanvas, { machine: machine.value, graphName: 'Pushdown automaton', instructionNodes: true, stateShape: shape, stateLabel: label, stateSubtitle: subtitle, edgeLabel: (s: string) => s,
            diagnostics: issues.value, focusRequest: focus.value, tool: tool.value, selection: selected.value, connectFrom: source.value, traceState: current.value?.state ?? null,
            onState, onEdge, onBackground, onMove: move, onCheck: () => { popup.value = 'validation'; }, onProperties: showProperties, onContextAction: onContext }),
          h('div', { class: 'graph-canvas-footer', role: 'status' }, [h('span', message.value || 'Right-click instructions for properties · drag background to pan')])
        ]),
        h('aside', { class: 'graph-sidebar graph-right', inert: rightCollapsed.value, 'aria-hidden': rightCollapsed.value }, [
          card('Graph overview', [h('p', { class: 'graph-muted' }, 'Input alphabet: ' + (machine.value.alphabet.join(', ') || '∅')), h('p', { class: 'graph-muted' }, 'Stack alphabet: ' + (stackAlphabet(machine.value).join(', ') || '∅')), h('p', { class: 'graph-muted' }, 'Δ is the blank symbol.')]),
          testCard(), card('Selection', properties())
        ])
      ]),
      dialog()
    ]);
  }
});
