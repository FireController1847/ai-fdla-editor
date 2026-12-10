import { computed, defineComponent, h, ref, shallowRef, watch, type VNode } from 'vue';
import { PopupDialog } from '../popup-dialog.ts';
import { GraphCanvas, type ContextAction, type Selection, type Tool } from './graph-canvas.ts';
import { GRID, WIDTH, HEIGHT, addState, displayLabel, emptyGraph, freePosition, graphDiagnostics, parseAlphabet, removeEdge, removeState, replaceLabel,
  snap, toggleStart, type GraphMachine, type GraphRules, type Point, type Transition, type GraphDiagnostic } from './model.ts';
import { downloadGraph, readGraphFile, type GraphDocument } from './graph-document.ts';
import { useGraphDraft } from './graph-draft.ts';
import './graph.css';

export interface DeterministicOperations {
  targetFor(machine: GraphMachine, from: number, symbol: string): number | null;
  setTransition(machine: GraphMachine, from: number, symbol: string, to: number | null): void;
  completeWithSink(machine: GraphMachine): boolean;
}
const tools: { id: Tool; icon: string; label: string }[] = [
  { id: 'select', icon: '↖', label: 'Select / move' },
  { id: 'state', icon: '○', label: 'State' },
  { id: 'final', icon: '◎', label: 'Final state' },
  { id: 'connect', icon: '→', label: 'Transition' }
];

export function createGraphWorkspace(name: string, rules: GraphRules, deterministic?: DeterministicOperations) {
  const isFA = rules.kind === 'fa';
  const prefix = rules.kind + '-workspace';
  return defineComponent({
    name,
    setup() {
      const machine = ref(rules.example());
      const tool = ref<Tool>('select');
      const selection = ref<Selection>(null);
      const connectFrom = ref<number | null>(null);
      const label = ref('a');
      const alphabetDraft = ref(machine.value.alphabet.join(' '));
      const message = ref('');
      const dialogError = ref('');
      const quickError = ref('');
      const focusRequest = ref<Point | null>(null);
      const word = ref(isFA ? 'aba' : 'aab');
      const step = ref(0);
      const leftCollapsed = ref(false);
      const rightCollapsed = ref(false);
      const popup = ref<'properties' | 'table' | 'alphabet' | 'reset' | 'validation' | 'load' | null>(null);
      const pendingGraph = shallowRef<GraphDocument | null>(null);
      const fileName = ref('');
      const readingFile = ref(false);
      let fileRequest = 0;
      const nameDraft = ref('');
      const edgeLabelDraft = ref('');
      let popupTrigger: HTMLElement | SVGElement | null = null;
      const diagnostics = computed(() => graphDiagnostics(machine.value, rules.kind));
      const validation = computed(() => diagnostics.value.map(issue => issue.message));
      const result = computed(() => rules.trace(machine.value, word.value));
      watch(result, () => { step.value = 0; });
      const activeState = computed(() => result.value.error ? null : result.value.states[step.value] ?? null);
      const selectedState = computed(() => {
        const selected = selection.value;
        return selected?.kind === 'state' ? machine.value.states.find(s => s.id === selected.id) : undefined;
      });
      watch(selection, () => { quickError.value = ''; });
      const selectedEdge = computed(() => {
        const selected = selection.value;
        return selected?.kind === 'edge' ? machine.value.transitions.filter(t => t.from === selected.from && t.to === selected.to) : [];
      });
      const nameFor = (id: number): string => machine.value.states.find(s => s.id === id)?.name ?? '—';
      const button = (text: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
        h('button', { type: 'button', class: 'graph-button', disabled, onClick: action, ...extra }, text);
      const card = (heading: string, children: (VNode | null)[]) =>
        h('section', { class: 'graph-card' }, [h('h3', heading), ...children]);
      function chooseTool(value: Tool): void {
        tool.value = value;
        connectFrom.value = null;
        message.value = '';
      }
      function onState(id: number): void {
        message.value = '';
        if (tool.value !== 'connect') { selection.value = { kind: 'state', id }; return; }
        if (connectFrom.value === null) {
          connectFrom.value = id;
          selection.value = { kind: 'state', id };
          return;
        }
        const from = connectFrom.value;
        const error = rules.connect(machine.value, from, id, label.value);
        connectFrom.value = null;
        if (error) { message.value = error; selection.value = { kind: 'state', id: from }; return; }
        selection.value = { kind: 'edge', from, to: id };
        rightCollapsed.value = false;
      }
      function onEdge(from: number, to: number): void {
        chooseTool('select');
        selection.value = { kind: 'edge', from, to };
        rightCollapsed.value = false;
      }
      function place(point: Point, final = tool.value === 'final'): void {
        const state = addState(machine.value, point, final);
        if (!state) { message.value = 'Choose an open grid position (64 states maximum).'; return; }
        selection.value = { kind: 'state', id: state.id };
        message.value = '';
      }
      function onBackground(point: Point): void {
        if (tool.value === 'state' || tool.value === 'final') { place(point); return; }
        selection.value = null;
        connectFrom.value = null;
        message.value = '';
      }
      function onMove(id: number, point: Point): void {
        const state = machine.value.states.find(s => s.id === id);
        const position = snap(point);
        if (state && freePosition(machine.value, position, id)) Object.assign(state, position);
      }
      function placeAutomatically(): void {
        // Preserve the canvas's logical center as the preferred placement region.
        const positions: Point[] = [];
        for (let y = 96; y <= HEIGHT - 96; y += GRID * 4) {
          for (let x = 96; x <= WIDTH - 96; x += GRID * 4) positions.push({ x, y });
        }
        positions.sort((a, b) => Math.hypot(a.x - WIDTH / 2, a.y - HEIGHT / 2) - Math.hypot(b.x - WIDTH / 2, b.y - HEIGHT / 2));
        const position = positions.find(p => freePosition(machine.value, p));
        if (position) place(position);
        else message.value = 'No open grid position.';
      }
      function closePopup(): void {
        fileRequest++;
        readingFile.value = false;
        pendingGraph.value = null;
        fileName.value = '';
        popup.value = null;
        dialogError.value = '';
        popupTrigger = null;
      }
      function openProperties(target: NonNullable<Selection>, origin?: Element | null): void {
        popupTrigger = origin instanceof HTMLElement || origin instanceof SVGElement ? origin : null;
        chooseTool('select');
        selection.value = target;
        nameDraft.value = selectedState.value?.name ?? '';
        edgeLabelDraft.value = '';
        dialogError.value = '';
        popup.value = 'properties';
      }
      function openAlphabet(): void {
        alphabetDraft.value = machine.value.alphabet.join(' ');
        dialogError.value = '';
        popup.value = 'alphabet';
      }
      function applyAlphabet(): void {
        try {
          const next = parseAlphabet(alphabetDraft.value);
          if (machine.value.transitions.some(t => Array.from(t.symbol).some(s => !next.includes(s)))) {
            dialogError.value = 'Remove transitions using the deleted symbols first.';
            return;
          }
          machine.value.alphabet = next;
          if (isFA && !next.includes(label.value)) label.value = next[0];
          connectFrom.value = null;
          closePopup();
        } catch (error) { dialogError.value = error instanceof Error ? error.message : String(error); }
      }
      function installMachine(next: GraphMachine): void {
        machine.value = next;
        alphabetDraft.value = next.alphabet.join(' ');
        label.value = next.alphabet[0];
        selection.value = null;
        focusRequest.value = null;
        step.value = 0;
        chooseTool('select');
      }
      const draft = useGraphDraft(machine, rules.kind, installMachine);
      function replaceMachine(next: GraphMachine): void {
        installMachine(next);
        closePopup();
      }
      function requestExample(): void {
        dialogError.value = '';
        popup.value = 'reset';
      }
      function requestLoad(): void {
        closePopup();
        popup.value = 'load';
      }
      async function chooseFile(event: Event): Promise<void> {
        const file = (event.target as HTMLInputElement).files?.[0];
        const request = ++fileRequest;
        pendingGraph.value = null;
        fileName.value = file?.name ?? '';
        dialogError.value = '';
        readingFile.value = !!file;
        if (!file) return;
        try {
          const document = await readGraphFile(file, rules.kind);
          if (request === fileRequest && popup.value === 'load') pendingGraph.value = document;
        } catch (error) {
          if (request === fileRequest) dialogError.value = error instanceof Error ? error.message : String(error);
        } finally {
          if (request === fileRequest) readingFile.value = false;
        }
      }
      function saveFile(): void {
        try {
          downloadGraph(machine.value, rules.kind);
          message.value = 'JSON export requested.';
        } catch (error) {
          message.value = error instanceof Error ? error.message : String(error);
        }
      }
      function deleteSelection(): void {
        const selected = selection.value;
        if (selected?.kind === 'state') removeState(machine.value, selected.id);
        if (selected?.kind === 'edge') removeEdge(machine.value, selected.from, selected.to);
        selection.value = null;
        connectFrom.value = null;
        message.value = '';
        if (popup.value === 'properties') closePopup();
      }
      function removeLabel(from: number, to: number, symbol: string): void {
        removeEdge(machine.value, from, to, symbol);
        if (!machine.value.transitions.some(t => t.from === from && t.to === to)) {
          selection.value = null;
          if (popup.value === 'properties') closePopup();
        }
      }
      function onContextAction(action: ContextAction): void {
        chooseTool('select');
        switch (action.kind) {
          case 'delete': selection.value = action.target; deleteSelection(); break;
          case 'start':
            toggleStart(machine.value, action.id, !isFA);
            selection.value = { kind: 'state', id: action.id };
            break;
          case 'toggle-final': {
            const state = machine.value.states.find(s => s.id === action.id);
            if (state) { state.final = !state.final; selection.value = { kind: 'state', id: state.id }; }
            break;
          }
          case 'remove-symbol':
            selection.value = { kind: 'edge', from: action.from, to: action.to };
            removeLabel(action.from, action.to, action.symbol);
            break;
          case 'add': place(action.point, action.final); break;
        }
      }
      function rename(): void {
        const state = selectedState.value;
        if (!state) return;
        const next = nameDraft.value.trim();
        if (!next || Array.from(next).length > 7 || machine.value.states.some(s => s.id !== state.id && s.name === next)) {
          dialogError.value = 'Names must be unique and 1–7 characters long.';
          return;
        }
        state.name = next;
        dialogError.value = '';
      }
      function destination(from: number, symbol: string) {
        const target = deterministic?.targetFor(machine.value, from, symbol) ?? null;
        return h('select', {
          class: ['graph-input', target === null && 'graph-missing'], value: target === null ? '' : String(target),
          'aria-label': 'Destination from ' + nameFor(from) + ' on ' + symbol,
          onChange: (event: Event) => {
            const value = (event.target as HTMLSelectElement).value;
            deterministic?.setTransition(machine.value, from, symbol, value === '' ? null : Number(value));
          }
        }, [h('option', { value: '' }, '— Missing —'),
          ...machine.value.states.map(s => h('option', { value: String(s.id), key: s.id }, s.name))]);
      }
      function labelEditor(edge: Transition, error: typeof quickError) {
        const update = (event: Event) => {
          const input = event.target as HTMLInputElement | HTMLSelectElement;
          error.value = replaceLabel(machine.value, rules, edge, input.value);
          if (error.value) input.value = isFA ? edge.symbol : displayLabel(edge.symbol);
        };
        const common = { class: 'graph-input', 'aria-label': 'Edit label ' + displayLabel(edge.symbol),
          onChange: update };
        return h('div', { class: 'graph-inline graph-label-editor', key: edge.symbol }, [
          isFA ? h('select', { ...common, value: edge.symbol },
            machine.value.alphabet.map(symbol => h('option', { value: symbol, key: symbol }, symbol)))
            : h('input', { ...common, value: displayLabel(edge.symbol), maxlength: 64, spellcheck: false, placeholder: 'Λ',
              onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); } }),
          button('×', () => { error.value = ''; removeLabel(edge.from, edge.to, edge.symbol); }, false,
            { title: 'Remove label ' + displayLabel(edge.symbol), 'aria-label': 'Remove label ' + displayLabel(edge.symbol), class: 'graph-button graph-icon-button' })
        ]);
      }
      function inspectIssue(issue: GraphDiagnostic): void {
        const target = issue.target;
        if (!target) return;
        chooseTool('select');
        selection.value = target;
        rightCollapsed.value = false;
        const first = machine.value.states.find(s => s.id === (target.kind === 'state' ? target.id : target.from));
        const second = target.kind === 'edge' ? machine.value.states.find(s => s.id === target.to) : first;
        if (first && second) focusRequest.value = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        closePopup();
      }
      function validationDetails() {
        if (!diagnostics.value.length) return [h('p', { class: 'graph-valid' }, '✓ All structural checks pass.')];
        return [
          h('p', { class: 'graph-muted' }, 'Highlighted components need attention. Select an issue to locate it on the graph.'),
          ...diagnostics.value.map((issue, index) => h('div', { class: 'graph-issue-row', key: index }, [
            h('span', issue.message),
            issue.target ? button('Locate', () => inspectIssue(issue)) : null
          ]))
        ];
      }
      function quickProperties() {
        const state = selectedState.value;
        const edge = selection.value;
        const error = quickError.value;
        const details = selection.value;
        const more = details ? button('More properties…', () => openProperties(details)) : null;
        if (state) {
          const missing = deterministic ? machine.value.alphabet.filter(symbol => deterministic.targetFor(machine.value, state.id, symbol) === null) : [];
          return card('Selected · ' + state.name, [
            h('div', { class: 'graph-inline graph-wrap' }, [
              h('label', { class: 'graph-check' }, [h('input', { type: 'checkbox', checked: machine.value.starts.includes(state.id),
                disabled: machine.value.starts.includes(state.id) && (isFA || machine.value.starts.length === 1),
                onChange: () => toggleStart(machine.value, state.id, !isFA) }), 'Start (−)']),
              h('label', { class: 'graph-check' }, [h('input', { type: 'checkbox', checked: state.final,
                onChange: (e: Event) => { state.final = (e.target as HTMLInputElement).checked; } }), 'Final (+)'])
            ]),
            missing.length ? h('div', { class: 'graph-missing-list' }, [
              h('p', { class: 'graph-warning' }, 'Missing transitions'),
              ...missing.map(symbol => h('div', { class: 'graph-property-row', key: symbol }, [h('code', symbol), destination(state.id, symbol)]))
            ]) : null,
            more
          ]);
        }
        if (edge?.kind === 'edge') return card('Selected · ' + nameFor(edge.from) + ' → ' + nameFor(edge.to), [
          h('p', { class: 'graph-muted' }, isFA ? 'Transition symbols' : 'Transition labels (Λ allowed)'),
          h('div', { class: 'graph-label-list' }, selectedEdge.value.map(t => labelEditor(t, quickError))),
          error ? h('p', { class: 'graph-warning', role: 'alert' }, error) : null,
          more
        ]);
        return card('Selection', [h('p', { class: 'graph-muted' }, 'Click a state or transition to edit it here.')]);
      }
      function properties() {
        const state = selectedState.value;
        if (state) return [
          h('label', { for: prefix + '-name' }, 'Name'),
          h('div', { class: 'graph-inline' }, [
            h('input', { id: prefix + '-name', class: 'graph-input', value: nameDraft.value, maxlength: 7,
              onInput: (e: Event) => { nameDraft.value = (e.target as HTMLInputElement).value; },
              onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') rename(); } }),
            button('Rename', rename)
          ]),
          h('div', { class: 'graph-inline graph-wrap' }, [
            h('label', { class: 'graph-check' }, [
              h('input', { type: 'checkbox', checked: machine.value.starts.includes(state.id),
                disabled: machine.value.starts.includes(state.id) && (isFA || machine.value.starts.length === 1),
                onChange: () => toggleStart(machine.value, state.id, !isFA) }), 'Start (−)'
            ]),
            h('label', { class: 'graph-check' }, [
              h('input', { type: 'checkbox', checked: state.final,
                onChange: (e: Event) => { state.final = (e.target as HTMLInputElement).checked; } }), 'Final (+)'
            ])
          ]),
          ...(deterministic ? [h('h3', 'Outgoing transitions'), ...machine.value.alphabet.map(symbol => h('div', { class: 'graph-property-row', key: symbol }, [
            h('code', symbol), destination(state.id, symbol)
          ]))] : []),
          button('Delete state', deleteSelection, false, { class: 'graph-button graph-danger' })
        ];
        const edge = selection.value;
        if (edge?.kind === 'edge') return [
          h('p', nameFor(edge.from) + ' → ' + nameFor(edge.to)),
          ...selectedEdge.value.map(t => labelEditor(t, dialogError)),
          ...(!isFA ? [
            h('label', { for: prefix + '-edge-label' }, 'Add label'),
            h('div', { class: 'graph-inline' }, [
              h('input', { id: prefix + '-edge-label', class: 'graph-input', value: edgeLabelDraft.value, maxlength: 64, placeholder: 'Λ',
                onInput: (e: Event) => { edgeLabelDraft.value = (e.target as HTMLInputElement).value; } }),
              button('Add', () => {
                dialogError.value = rules.connect(machine.value, edge.from, edge.to, edgeLabelDraft.value);
                if (!dialogError.value) edgeLabelDraft.value = '';
              })
            ])
          ] : []),
          button('Delete connection', deleteSelection, false, { class: 'graph-button graph-danger' })
        ];
        return [h('p', 'No component selected.')];
      }
      function table() {
        return h('div', { class: 'graph-table-scroll' }, [
          h('table', { class: 'graph-table' }, [
            h('thead', [h('tr', deterministic
              ? [h('th', { scope: 'col' }, 'State'), ...machine.value.alphabet.map(symbol => h('th', { scope: 'col', key: symbol }, symbol))]
              : ['From', 'Label', 'To'].map(column => h('th', { scope: 'col' }, column)))]),
            h('tbody', deterministic ? machine.value.states.map(s => h('tr', { key: s.id }, [
              h('th', { scope: 'row' }, (machine.value.starts.includes(s.id) ? '− ' : '') + (s.final ? '+ ' : '') + s.name),
              ...machine.value.alphabet.map(symbol => h('td', { key: symbol }, [destination(s.id, symbol)]))
            ])) : machine.value.transitions.map(t => h('tr', { key: JSON.stringify([t.from, t.to, t.symbol]) }, [
              h('td', nameFor(t.from)), h('td', displayLabel(t.symbol)), h('td', nameFor(t.to))
            ])))
          ])
        ]);
      }
      function renderPopup() {
        const current = popup.value;
        if (!current) return null;
        const title = current === 'properties' ? (selectedState.value ? 'State · ' + selectedState.value.name : 'Transition properties')
          : current === 'table' ? 'Transition table' : current === 'alphabet' ? 'Alphabet (Σ)' : current === 'validation' ? 'Graph validation' : current === 'load' ? 'Load graph' : 'Load example?';
        return h(PopupDialog, { title, headingId: prefix + '-dialog', width: current === 'table' ? 760 : 420, returnFocus: popupTrigger, onClose: closePopup }, {
          default: () => h('div', { class: 'graph-dialog-body' }, [
            ...(current === 'properties' ? properties() : current === 'table' ? [table()] : current === 'validation' ? validationDetails() : current === 'alphabet' ? [
              h('label', { for: prefix + '-alphabet' }, 'Individual letters or digits'),
              h('input', { id: prefix + '-alphabet', class: 'graph-input', value: alphabetDraft.value, maxlength: 64,
                onInput: (e: Event) => { alphabetDraft.value = (e.target as HTMLInputElement).value; },
                onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') applyAlphabet(); } }),
              button('Apply', applyAlphabet)
            ] : current === 'load' ? [
              h('p', 'Choose a JSON file for this editor. Loading replaces the current graph and its local draft.'),
              h('label', { for: prefix + '-file' }, 'Graph JSON'),
              h('input', { id: prefix + '-file', type: 'file', accept: '.json,application/json', class: 'graph-input graph-file-input',
                onChange: (event: Event) => { void chooseFile(event); } }),
              readingFile.value ? h('p', { role: 'status', class: 'graph-muted' }, 'Reading file…') : null,
              pendingGraph.value ? h('p', { class: 'graph-valid', role: 'status' }, fileName.value + ' · ' + pendingGraph.value.graph.states.length + ' states · ' + pendingGraph.value.graph.transitions.length + ' transitions') : null,
              h('div', { class: 'graph-inline graph-wrap' }, [
                button('Cancel', closePopup),
                button('Load and replace', () => { if (pendingGraph.value) replaceMachine(pendingGraph.value.graph); }, !pendingGraph.value || readingFile.value)
              ]),
              h('hr', { class: 'graph-context-divider' }),
              h('p', { class: 'graph-muted' }, 'Or replace the current draft with an empty graph.'),
              button('Start blank', () => replaceMachine(emptyGraph()), readingFile.value)
            ] : [
              h('p', 'This replaces the current graph and its locally saved draft with the example. Export your current graph first to keep a separate copy.'),
              h('div', { class: 'graph-inline' }, [button('Cancel', closePopup), button('Replace', () => replaceMachine(rules.example()), false, { class: 'graph-button graph-danger' })])
            ]),
            dialogError.value ? h('p', { class: 'graph-warning', role: 'alert' }, dialogError.value) : null
          ])
        });
      }
      function testCard() {
        const trace = result.value;
        const hasPath = !trace.error && trace.states.length > 0;
        return card('Test word', [
          h('input', { class: 'graph-input', value: word.value, maxlength: 512, placeholder: 'Λ',
            'aria-label': 'Test word (Λ for null word)', spellcheck: false,
            onInput: (e: Event) => { word.value = (e.target as HTMLInputElement).value; } }),
          h('p', { role: 'status', class: ['graph-test-status', trace.error || !trace.accepted ? 'graph-warning' : 'graph-valid'] },
            trace.error || (trace.accepted ? 'Accepted' : 'Rejected')),
          h('p', { class: 'graph-muted graph-trace-status' }, hasPath ? (isFA ? 'Step ' : 'Path · step ') + step.value + '/' + trace.symbols.length + ' · ' + nameFor(trace.states[step.value]) : 'No trace available.'),
          h('div', { class: 'graph-trace-controls' }, [
            button('↺', () => { step.value = 0; }, !hasPath || step.value === 0, { title: 'Reset trace', 'aria-label': 'Reset trace' }),
            button('←', () => { step.value--; }, !hasPath || step.value === 0, { title: 'Previous step', 'aria-label': 'Previous step' }),
            button('→', () => { step.value++; }, !hasPath || step.value >= trace.symbols.length, { title: 'Next step', 'aria-label': 'Next step' })
          ]),
          h('p', { class: 'graph-muted graph-next-label' }, hasPath && step.value < trace.symbols.length ? 'Next: ' + displayLabel(trace.symbols[step.value]) : '—')
        ]);
      }
      return () => !draft.ready.value ? h('div', { class: 'graph-loading', role: 'status' }, 'Restoring local graph…') : h('div', { class: ['graph-workspace', leftCollapsed.value && 'graph-left-collapsed', rightCollapsed.value && 'graph-right-collapsed'] }, [
        h('aside', { id: prefix + '-tools', class: 'graph-sidebar graph-left', inert: leftCollapsed.value, 'aria-hidden': leftCollapsed.value, 'aria-label': 'Graph tools' }, [
          card('Tools', [
            ...tools.map(item => button(item.icon + '  ' + item.label, () => chooseTool(item.id), false,
              { key: item.id, class: ['graph-button', 'graph-tool-button', tool.value === item.id && 'graph-tool-active'], 'aria-pressed': tool.value === item.id })),
            button('Place automatically', placeAutomatically)
          ]),
          card('Workspace', [
            button('Save', saveFile, false, { title: 'Export graph as JSON' }),
            button('Load', requestLoad, false, { title: 'Import graph JSON or start blank' }),
            button('Example', requestExample, false, { title: 'Replace with example graph' }),
            h('p', { role: 'status', class: ['graph-save-status', draft.status.value === 'error' ? 'graph-warning' : 'graph-muted'] },
              draft.status.value === 'error' ? draft.error.value : draft.status.value === 'saving' ? 'Saving locally…' : '✓ Saved locally')
          ]),
          ...(deterministic ? [card('Actions', [button('Complete with black hole', () => {
            message.value = deterministic.completeWithSink(machine.value) ? 'All transitions are defined.' : 'No room for another state.';
          }, !machine.value.states.length || !validation.value.length)])] : []),
            ...(tool.value === 'connect' ? [card('Transition options', [
              h('label', { for: prefix + '-label' }, isFA ? 'Symbol' : 'Label (Λ allowed)'),
              isFA ? h('select', { id: prefix + '-label', class: 'graph-input', value: label.value,
                onChange: (e: Event) => { label.value = (e.target as HTMLSelectElement).value; connectFrom.value = null; } },
                machine.value.alphabet.map(symbol => h('option', { value: symbol, key: symbol }, symbol)))
                : h('input', { id: prefix + '-label', class: 'graph-input', value: label.value, maxlength: 64, placeholder: 'Λ',
                  onInput: (e: Event) => { label.value = (e.target as HTMLInputElement).value; connectFrom.value = null; } }),
              h('p', { class: 'graph-muted', role: 'status' }, connectFrom.value === null ? 'Select source.' : 'From ' + nameFor(connectFrom.value) + ': select destination.'),
              button('Cancel', () => { connectFrom.value = null; }, connectFrom.value === null)
            ])] : []),
        ]),
        h('div', { class: 'graph-center' }, [
          h('div', { class: 'graph-canvas-header' }, [
            h('div', { class: 'graph-header-info' }, [
              h('strong', 'Graph'),
              h('span', { class: ['graph-save-indicator', draft.status.value === 'error' ? 'graph-warning' : 'graph-muted'], title: draft.error.value || 'Local draft autosave', role: 'status' }, draft.status.value === 'error' ? '⚠ Not saving' : draft.status.value === 'saving' ? 'Saving…' : '✓ Saved'),
              h('span', { class: 'graph-muted' }, machine.value.states.length + ' states · ' + machine.value.transitions.length + ' transitions')
            ]),
            h('div', { class: 'graph-sidebar-controls' }, [
              button(validation.value.length ? '⚠ Check graph' : '✓ Valid', () => { popup.value = 'validation'; }, false, { class: ['graph-button', 'graph-validation-button', validation.value.length ? 'graph-warning' : 'graph-valid'], title: validation.value.length ? validation.value.length + ' structural issue(s)' : 'All structural checks pass' }),
              button('Table', () => { popup.value = 'table'; }),
              button(leftCollapsed.value ? 'Show tools' : 'Hide tools', () => { leftCollapsed.value = !leftCollapsed.value; }, false,
                { 'aria-controls': prefix + '-tools', 'aria-expanded': !leftCollapsed.value }),
              button(rightCollapsed.value ? 'Show details' : 'Hide details', () => { rightCollapsed.value = !rightCollapsed.value; }, false,
                { 'aria-controls': prefix + '-tests', 'aria-expanded': !rightCollapsed.value })
            ])
          ]),
          h(GraphCanvas, {
            machine: machine.value, graphName: rules.title, multipleStarts: !isFA, tool: tool.value, selection: selection.value,
            connectFrom: connectFrom.value, traceState: activeState.value, diagnostics: diagnostics.value, focusRequest: focusRequest.value,
            onState, onEdge, onBackground, onMove, onContextAction, onProperties: openProperties,
            onCheck: () => { popup.value = 'validation'; }
          }),
          h('div', { class: 'graph-canvas-footer', role: 'status' }, [
            h('span', message.value || (tool.value === 'connect' ? (connectFrom.value === null ? 'Select source state.' : 'Select destination state.') : 'Right-click a component for actions · drag background to pan')),
            button('Properties', () => { if (selection.value) openProperties(selection.value); }, !selection.value)
          ])
        ]),
        h('aside', { id: prefix + '-tests', class: 'graph-sidebar graph-right', inert: rightCollapsed.value, 'aria-hidden': rightCollapsed.value, 'aria-label': 'Alphabet, tests and selection' }, [
          card('Graph settings', [
            h('div', { class: 'graph-inline graph-wrap' }, [
              h('span', { class: 'graph-grow' }, 'Σ = {' + machine.value.alphabet.join(', ') + '}'),
              button('Edit', openAlphabet)
            ]),
            h('p', { role: 'status', class: validation.value.length ? 'graph-warning' : 'graph-valid' }, validation.value.length ? validation.value.length + ' issue(s) · see Check graph' : 'All structural checks pass')
          ]),
          testCard(),
          quickProperties()
        ]),
        renderPopup()
      ]);
    }
  });
}
