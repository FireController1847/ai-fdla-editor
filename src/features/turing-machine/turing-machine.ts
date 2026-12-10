import { computed, defineComponent, h, ref, watch, type VNode } from 'vue';
import { decodeTuring, type TuringDocument } from './document.ts';
import { turingExamples } from './examples.ts';
import type { NodeShape } from '../../components/graph/node-shape.ts';
import { GraphCanvas, type ContextAction, type Selection, type Tool } from '../../components/graph/graph-canvas.ts';
import { freePosition, removeEdge, snap, type GraphDiagnostic, type Point, type State, type Transition } from '../../components/graph/model.ts';
import { WorkspaceDialog } from '../../components/workspace/workspace-dialog.ts';
import { useDraft } from '../../components/workspace/use-draft.ts';
import { downloadDocument } from '../../components/workspace/document.ts';
import { PopupDialog } from '../../components/popup-dialog.ts';
import { BLANK, OPERATIONS, connect, deleteNode, diagnostics, displayInstruction, emptyTuring, halt, normalizeInput,
  parseInstruction, place, replaceInstruction, simulate, stateName, sync, tapeAlphabet,
  type Operation, type Direction, type Instruction, type TuringMachineModel, type TuringState } from './model.ts';
import { tapeStrip } from '../../components/machines/tape-strip.ts';
import '../../components/graph/graph.css';
import './turing-machine.css';

export const TuringMachine = defineComponent({
  name: 'TuringMachine',
  setup() {
    const machine = ref(turingExamples[0].create());
    const excluded = ref<string[]>([]);
    const tool = ref<Tool>('select');
    const operation = ref<Operation>('STATE');
    const selected = ref<Selection>(null);
    const source = ref<number | null>(null);
    const read = ref('a'), write = ref('a'), direction = ref<Direction>('R');
    const message = ref('');
    const word = ref(turingExamples[0].word);
    const step = ref(0);
    const focus = ref<Point | null>(null);
    const leftCollapsed = ref(false), rightCollapsed = ref(false);
    const popup = ref<'properties' | 'validation' | 'table' | 'trace' | 'new' | 'example' | 'load' | null>(null);
    const issues = computed(() => diagnostics(machine.value));
    const result = computed(() => simulate(machine.value, word.value, excluded.value));
    const current = computed(() => result.value.path[step.value]);
    watch(result, () => { step.value = 0; });
    const selectedState = computed(() => {
      const s = selected.value;
      return s?.kind === 'state' ? machine.value.states.find(n => n.id === s.id) : undefined;
    });
    const selectedEdge = computed(() => {
      const s = selected.value;
      return s?.kind === 'edge' ? machine.value.transitions.filter(t => t.from === s.from && t.to === s.to) : [];
    });
    const nameFor = (id: number) => {
      const node = machine.value.states.find(s => s.id === id);
      return node ? stateName(node) : '—';
    };
    const button = (label: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
      h('button', { class: 'graph-button', type: 'button', disabled, onClick: action, ...extra }, label);
    const card = (title: string, children: (VNode | null)[]) => h('section', { class: 'graph-card' }, [h('h3', title), ...children]);
    function choose(value: Tool) { tool.value = value; source.value = null; message.value = ''; }
    function install(next: TuringMachineModel) { machine.value = next; excluded.value = []; selected.value = null; focus.value = null; choose('select'); step.value = 0; }
    function encode() { return decodeTuring({format:'fdla-editor.workspace',version:1,kind:'tm',machine:machine.value,excluded:excluded.value}); }
    function hydrate(value: TuringDocument) { install(value.machine); excluded.value=value.excluded; }
    const draft = useDraft('turing-machine', ()=>[machine.value,excluded.value], encode, decodeTuring, hydrate);
    function saveFile() { try { downloadDocument(encode(), 'turing-machine.json'); message.value='JSON export requested.'; } catch(e) { message.value=e instanceof Error?e.message:String(e); } }
    function add(point: Point) {
      const state = place(machine.value, point, operation.value);
      if (!state) { message.value = 'Choose an open position; only one START and up to 64 states are allowed.'; return; }
      selected.value = { kind: 'state', id: state.id };
      rightCollapsed.value = false;
      message.value = '';
    }
    function onState(id: number) {
      if (tool.value !== 'connect') { selected.value = { kind: 'state', id }; rightCollapsed.value = false; return; }
      if (source.value === null) {
        const state = machine.value.states.find(s => s.id === id);
        if (!state || halt(state.operation)) { message.value = 'Halt states have no exits.'; return; }
        source.value = id;
        selected.value = { kind: 'state', id };
        return;
      }
      const from = source.value;
      message.value = connect(machine.value, from, id, read.value, write.value, direction.value);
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
    function setOperation(state: TuringState, value: Operation) {
      if (value === 'START' && machine.value.states.some(s => s.id !== state.id && s.operation === 'START')) { message.value = 'Only one START is allowed. Change the existing START first.'; return; }
      state.operation = value; sync(machine.value);
      message.value = '';
    }
    function label(state: State) { return nameFor(state.id); }
    function shape(state: State): NodeShape {
      return machine.value.states.find(s => s.id === state.id)?.operation === 'STATE' ? 'circle' : 'oval';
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
    function symbolInput(label: string, value: string, change: (value: string) => void, live = false) {
      return h('label', { class: 'tm-field' }, [
        h('span', label),
        h('input', { class: 'graph-input', value, maxlength: 2, placeholder: BLANK, spellcheck: false,
          [live ? 'onInput' : 'onChange']: (event: Event) => {
            const input = event.target as HTMLInputElement;
            change(input.value);
            if (!live && message.value) input.value = value;
          },
          onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }
        })
      ]);
    }
    function directionInput(value: Direction, change: (value: Direction) => void) {
      return h('label', { class: 'tm-field' }, [
        h('span', 'Move'),
        h('select', { class: 'graph-input', value, onChange: (event: Event) => {
          const input = event.target as HTMLSelectElement;
          change(input.value as Direction);
          if (message.value) input.value = value;
        } }, [h('option', { value: 'L' }, 'L ←'), h('option', { value: 'R' }, 'R →')])
      ]);
    }
    function edit(edge: Transition, instruction: Instruction) {
      message.value = replaceInstruction(machine.value, edge, instruction.read, instruction.write, instruction.move);
    }
    function edgeEditor(edge: Transition) {
      const instruction = parseInstruction(edge.symbol);
      if (!instruction) return h('p', { class: 'graph-warning', key: edge.symbol }, 'Invalid instruction.');
      return h('div', { class: 'tm-rule', key: edge.symbol }, [
        h('div', { class: 'tm-rule-fields' }, [
          symbolInput('Read', instruction.read, value => edit(edge, { ...instruction, read: value })),
          symbolInput('Write', instruction.write, value => edit(edge, { ...instruction, write: value })),
          directionInput(instruction.move, value => edit(edge, { ...instruction, move: value }))
        ]),
        button('Remove instruction', () => {
          removeEdge(machine.value, edge.from, edge.to, edge.symbol); sync(machine.value);
          if (!selectedEdge.value.length) { selected.value = null; if (popup.value === 'properties') popup.value = null; }
        })
      ]);
    }
    function properties(): (VNode | null)[] {
      const state = selectedState.value;
      if (state) return [
        h('p', { class: 'graph-muted' }, nameFor(state.id)),
        h('label', 'State type'),
        selectOperation(state.operation, op => setOperation(state, op), 'State type'),
        button('Delete state', removeSelection, false, { class: 'graph-button graph-danger' })
      ];
      const edge = selected.value;
      if (edge?.kind === 'edge') return [
        h('p', { class: 'graph-muted' }, nameFor(edge.from) + ' → ' + nameFor(edge.to)),
        ...selectedEdge.value.map(edgeEditor),
        button('Delete connection', removeSelection, false, { class: 'graph-button graph-danger' })
      ];
      return [h('p', { class: 'graph-muted' }, 'Select a state or transition.')];
    }
    function tapeView() {
      const tape = current.value?.tape ?? Array.from(normalizeInput(word.value));
      const head = current.value?.head ?? 0;
      const begin = Math.max(0, head - 3), end = Math.max(head + 5, begin + 8);
      const symbols = Array.from({ length: end - begin }, (_, i) => tape[begin + i] ?? BLANK);
      return h('div', { class: 'tm-tape' }, [
        h('p', { class: 'graph-muted' }, 'Tape · head at cell ' + head),
        tapeStrip(symbols, head - begin, 'Tape cells ' + begin + ' through ' + (end - 1) + ', head at cell ' + head),
        h('div', { class: 'tm-tape-ends' }, [h('span', begin === 0 ? 'Cell 0 · left boundary' : '… cell ' + begin), h('span', '… →')])
      ]);
    }
    function alphabetControls() {
      const symbols = machine.value.alphabet;
      return [
        h('p', { class: 'graph-muted' }, 'Input alphabet: ' + (symbols.filter(s => !excluded.value.includes(s)).join(', ') || '∅')),
        h('p', { class: 'graph-muted' }, 'Tape alphabet: ' + tapeAlphabet(machine.value).join(', ')),
        h('p', { class: 'graph-muted' }, 'Δ denotes a blank tape cell. Mark auxiliary symbols as tape-only if needed.'),
        ...(symbols.length ? [h('details', { class: 'tm-symbols' }, [
          h('summary', 'Tape-only symbols'),
          ...symbols.map(symbol => h('label', { key: symbol, class: 'graph-inline' }, [
            h('input', { type: 'checkbox', checked: excluded.value.includes(symbol), onChange: (e: Event) => {
              excluded.value = (e.target as HTMLInputElement).checked
                ? [...excluded.value, symbol] : excluded.value.filter(s => s !== symbol);
            } }), symbol
          ]))
        ])] : [])
      ];
    }
    function testCard() {
      const tested = result.value, path = tested.path;
      return card('Test word', [
        h('input', { class: 'graph-input', value: word.value, maxlength: 256, placeholder: 'Λ', 'aria-label': 'Test word',
          onInput: (e: Event) => { word.value = (e.target as HTMLInputElement).value; } }),
        h('p', { role: 'status', class: ['graph-test-status', tested.status === 'accepted' ? 'graph-valid' : tested.status === 'unknown' || tested.status === 'loop' ? 'graph-muted' : 'graph-warning'] }, tested.message),
        h('p', { class: 'graph-muted' }, path.length ? 'Step ' + step.value + ' / ' + (path.length - 1) + ' · ' + nameFor(current.value?.state ?? -1) : 'No trace available'),
        h('div', { class: 'graph-trace-controls' }, [
          button('↺', () => { step.value = 0; }, step.value === 0, { title: 'Reset trace' }),
          button('←', () => { step.value--; }, step.value === 0, { title: 'Previous step' }),
          button('→', () => { step.value++; }, !path.length || step.value >= path.length - 1, { title: 'Next step' }),
          button('⇥', () => { step.value = path.length - 1; }, !path.length || step.value >= path.length - 1, { title: 'Final step' })
        ]),
        h('p', { class: 'graph-muted' }, current.value?.action ?? 'Initial tape'),
        tapeView(),
        button('Trace table', () => { popup.value = 'trace'; }, !path.length)
      ]);
    }
    function table(trace = false) {
      const headings = trace ? ['Step', 'State', 'Action', 'Head', 'Tape (nonblank extent)'] : ['Source', 'Read', 'Write', 'Move', 'Destination'];
      const path = result.value.path;
      const begin = trace ? Math.max(0, Math.min(step.value - 50, path.length - 150)) : 0;
      const end = Math.min(path.length, begin + 150);
      const rows = trace ? path.slice(begin, end).map((c, i) => [String(begin+i), nameFor(c.state), c.action, String(c.head), c.tape.join('') || BLANK])
        : machine.value.transitions.map(t => {
          const i = parseInstruction(t.symbol);
          return [nameFor(t.from), i?.read ?? '—', i?.write ?? '—', i?.move ?? '—', nameFor(t.to)];
        });
      return h('div', { class: 'graph-dialog-body' }, [
        trace ? h('div', { class: 'graph-inline graph-wrap' }, [
          button('Previous 150', () => { step.value = Math.max(0, begin - 100); }, begin === 0),
          h('span', { class: 'graph-muted' }, 'Steps ' + begin + '–' + (end - 1) + ' of ' + (path.length - 1)),
          button('Next 150', () => { step.value = Math.min(path.length - 1, end + 50); }, end >= path.length)
        ]) : null,
        h('div', { class: 'graph-table-scroll' }, [h('table', { class: 'graph-table tm-table' }, [
          h('thead', [h('tr', headings.map(s => h('th', { scope: 'col' }, s)))]),
          h('tbody', rows.map((row, i) => h('tr', { key: i, class: trace && begin+i === step.value ? 'tm-trace-active' : undefined }, row.map(s => h('td', s)))))
        ])])
      ]);
    }
    function dialog() {
      const p = popup.value;
      if (!p) return null;
      if (p === 'new' || p === 'example' || p === 'load') return h(WorkspaceDialog, { action:p, headingId:'tm-workspace-dialog', examples:turingExamples, decode:decodeTuring, onNew:()=>install(emptyTuring()), onExample:(i:number)=>{const e=turingExamples[i]; install(e.create()); word.value=e.word; excluded.value=e.excluded.slice();}, onLoad:(value:object)=>hydrate(value as TuringDocument), onClose:()=>{popup.value=null;} });
      const title = { properties: 'State / transition properties', validation: 'Graph validation', table: 'Transition table', trace: 'Trace table' }[p];
      return h(PopupDialog, { title, headingId: 'tm-dialog', width: p === 'table' || p === 'trace' ? 900 : 440, onClose: () => { popup.value = null; } }, {
        default: () => h('div', { class: 'graph-dialog-body' }, p === 'properties' ? [...properties(), message.value ? h('p', { class: 'graph-warning' }, message.value) : null] : p === 'table' || p === 'trace' ? [table(p === 'trace')] :
          (issues.value.length ? issues.value.map((issue, i) => h('div', { class: 'graph-issue-row', key: i }, [h('span', issue.message), issue.target ? button('Locate', () => locate(issue)) : null])) : [h('p', { class: 'graph-valid' }, 'All structural checks pass.')]))

      });
    }

    return () => !draft.ready.value ? h('p', {role:'status'}, 'Restoring local workspace…') : h('div', { class: 'tm-app' }, [
      h('div', { class: ['graph-workspace', leftCollapsed.value && 'graph-left-collapsed', rightCollapsed.value && 'graph-right-collapsed'] }, [
        h('aside', { class: 'graph-sidebar graph-left', inert: leftCollapsed.value, 'aria-hidden': leftCollapsed.value }, [
          card('Tools', [
            button('↖ Select / move', () => choose('select'), false, { class: ['graph-button', tool.value === 'select' && 'graph-tool-active'] }),
            button('○ Add state', () => choose('state'), false, { class: ['graph-button', tool.value === 'state' && 'graph-tool-active'] }),
            selectOperation(operation.value, value => { operation.value = value; choose('state'); }, 'State to place'),
            button('→ Connect', () => choose('connect'), false, { class: ['graph-button', tool.value === 'connect' && 'graph-tool-active'] }),
            tool.value === 'connect' ? h('p', { class: 'graph-muted' }, source.value === null ? 'Select source.' : 'Select destination.') : null,
            tool.value === 'connect' ? h('div', { class: 'tm-branch-input' }, [
              symbolInput('Read', read.value, value => { read.value = value; }, true),
              symbolInput('Write', write.value, value => { write.value = value; }, true),
              directionInput(direction.value, value => { direction.value = value; message.value = ''; }),
              h('div', { class: 'graph-inline graph-wrap' }, [
                button('Read Δ', () => { read.value = BLANK; }),
                button('Write Δ', () => { write.value = BLANK; })
              ])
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
          h(GraphCanvas, { machine: machine.value, graphName: 'Turing Machine', instructionNodes: true, stateShape: shape, stateLabel: label, stateSubtitle: () => '', edgeLabel: displayInstruction,
            diagnostics: issues.value, focusRequest: focus.value, tool: tool.value, selection: selected.value, connectFrom: source.value, traceState: current.value?.state ?? null,
            onState, onEdge, onBackground, onMove: move, onCheck: () => { popup.value = 'validation'; }, onProperties: showProperties, onContextAction: onContext }),
          h('div', { class: 'graph-canvas-footer', role: 'status' }, [h('span', message.value || 'Right-click states or transitions for properties · drag background to pan')])
        ]),
        h('aside', { class: 'graph-sidebar graph-right', inert: rightCollapsed.value, 'aria-hidden': rightCollapsed.value }, [
          card('Graph overview', alphabetControls()),
          testCard(), card('Selection', properties())
        ])
      ]),
      dialog()
    ]);
  }
});
