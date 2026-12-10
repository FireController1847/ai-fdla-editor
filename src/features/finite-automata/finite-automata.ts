import { computed, defineComponent, h, ref, watch } from 'vue';
import { GraphCanvas, type ContextAction, type Selection, type Tool } from './graph-canvas.ts';
import { GRID, WIDTH, HEIGHT, addState, completeWithSink, emptyMachine, exampleMachine, freePosition, issues,
  missingTransitions, parseAlphabet, removeState, setTransition, snap, targetFor, trace,
  type Point } from './model.ts';
import './finite-automata.css';

const tools: { id: Tool; label: string; icon: string; help: string }[] = [
  { id: 'select', label: 'Select / move', icon: '↖', help: 'Select a state or arrow. Drag states to move them.' },
  { id: 'state', label: 'State', icon: '○', help: 'Click an empty grid position to place a state.' },
  { id: 'final', label: 'Final state', icon: '◎', help: 'Click an empty grid position to place an accepting state.' },
  { id: 'connect', label: 'Transition', icon: '→', help: 'Choose a symbol, then click the source and destination states. Click the same state twice for a loop.' }
];

export const FiniteAutomata = defineComponent({
  name: 'FiniteAutomata',
  setup() {
    const machine = ref(exampleMachine());
    const tool = ref<Tool>('select');
    const selection = ref<Selection>(null);
    const connectFrom = ref<number | null>(null);
    const symbol = ref('a');
    const alphabetDraft = ref('ab');
    const message = ref('');
    const word = ref('aba');
    const step = ref(0);
    const leftCollapsed = ref(false);
    const rightCollapsed = ref(false);
    const validation = computed(() => issues(machine.value));
    const missing = computed(() => missingTransitions(machine.value));
    const result = computed(() => trace(machine.value, word.value));
    watch(result, () => { step.value = 0; });
    const activeState = computed(() => result.value.error ? null : result.value.states[step.value] ?? null);
    const selectedState = computed(() => {
      const selected = selection.value;
      return selected?.kind === 'state' ? machine.value.states.find(s => s.id === selected.id) : undefined;
    });
    const selectedEdge = computed(() => {
      const selected = selection.value;
      return selected?.kind === 'edge' ? machine.value.transitions.filter(t => t.from === selected.from && t.to === selected.to) : [];
    });
    const nameFor = (id: number): string => machine.value.states.find(s => s.id === id)?.name ?? '—';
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
      if (targetFor(machine.value, from, symbol.value) !== null) {
        message.value = nameFor(from) + ' already has a transition for ' + symbol.value + '. Change its destination in Properties instead.';
        connectFrom.value = null;
        selection.value = { kind: 'state', id: from };
        return;
      }
      setTransition(machine.value, from, symbol.value, id);
      selection.value = { kind: 'edge', from, to: id };
      connectFrom.value = null;
    }
    function onEdge(from: number, to: number): void {
      chooseTool('select');
      selection.value = { kind: 'edge', from, to };
    }
    function place(point: Point, final = tool.value === 'final'): void {
      const state = addState(machine.value, point, final);
      if (!state) { message.value = 'Choose an open grid position; at most 64 states are supported.'; return; }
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
      const pos = snap(point);
      if (state && freePosition(machine.value, pos, id)) Object.assign(state, pos);
    }
    function placeAutomatically(): void {
      if (tool.value !== 'state' && tool.value !== 'final') chooseTool('state');
      for (let y = 144; y <= HEIGHT - 96; y += GRID * 5) {
        for (let x = 144; x <= WIDTH - 96; x += GRID * 5) {
          if (freePosition(machine.value, { x, y })) { place({ x, y }); return; }
        }
      }
      message.value = 'No open grid position.';
    }
    function applyAlphabet(): void {
      try {
        const next = parseAlphabet(alphabetDraft.value);
        if (machine.value.transitions.some(t => !next.includes(t.symbol))) {
          message.value = 'Remove transitions using the deleted symbols before changing the alphabet.';
          return;
        }
        machine.value.alphabet = next;
        alphabetDraft.value = next.join(' ');
        if (!next.includes(symbol.value)) symbol.value = next[0];
        connectFrom.value = null;
        message.value = '';
      } catch (error) { message.value = error instanceof Error ? error.message : String(error); }
    }
    function reset(example: boolean): void {
      if (machine.value.states.length && !window.confirm('Replace the current automaton?')) return;
      machine.value = example ? exampleMachine() : emptyMachine();
      alphabetDraft.value = machine.value.alphabet.join(' ');
      symbol.value = machine.value.alphabet[0];
      selection.value = null;
      chooseTool('select');
    }
    function deleteSelection(): void {
      const selected = selection.value;
      if (selected?.kind === 'state') removeState(machine.value, selected.id);
      if (selected?.kind === 'edge') {
        for (const t of selectedEdge.value) setTransition(machine.value, t.from, t.symbol, null);
      }
      selection.value = null;
      connectFrom.value = null;
      message.value = '';
    }
    function onContextAction(action: ContextAction): void {
      // Context actions address the clicked item directly, not the current tool.
      chooseTool('select');
      switch (action.kind) {
        case 'properties':
          selection.value = action.target;
          rightCollapsed.value = false;
          break;
        case 'delete':
          selection.value = action.target;
          deleteSelection();
          break;
        case 'start':
          if (machine.value.states.some(s => s.id === action.id)) {
            machine.value.start = action.id;
            selection.value = { kind: 'state', id: action.id };
          }
          break;
        case 'toggle-final': {
          const state = machine.value.states.find(s => s.id === action.id);
          if (state) {
            state.final = !state.final;
            selection.value = { kind: 'state', id: state.id };
          }
          break;
        }
        case 'remove-symbol':
          if (targetFor(machine.value, action.from, action.symbol) === action.to) {
            setTransition(machine.value, action.from, action.symbol, null);
          }
          selection.value = machine.value.transitions.some(t => t.from === action.from && t.to === action.to)
            ? { kind: 'edge', from: action.from, to: action.to } : null;
          break;
        case 'add':
          place(action.point, action.final);
          break;
      }
    }
    function rename(id: number, value: string, input: HTMLInputElement): void {
      const state = machine.value.states.find(s => s.id === id);
      if (!state) return;
      const next = value.trim();
      if (!next || Array.from(next).length > 7 || machine.value.states.some(s => s.id !== id && s.name === next)) {
        message.value = 'State names must be unique and 1–7 characters long.';
        input.value = state.name;
        return;
      }
      state.name = next;
      message.value = '';
    }
    const button = (label: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'fa-button', disabled, onClick: action, ...extra }, label);
    const card = (heading: string, children: ReturnType<typeof h>[]) =>
      h('section', { class: 'fa-card' }, [h('h3', heading), ...children]);
    function destination(from: number, letter: string) {
      const target = targetFor(machine.value, from, letter);
      return h('select', {
        class: ['fa-input', target === null && 'fa-missing'], value: target === null ? '' : String(target),
        'aria-label': 'Destination from ' + nameFor(from) + ' on ' + letter,
        onChange: (event: Event) => {
          const value = (event.target as HTMLSelectElement).value;
          setTransition(machine.value, from, letter, value === '' ? null : Number(value));
          message.value = '';
        }
      }, [h('option', { value: '' }, '— Missing —'),
        ...machine.value.states.map(s => h('option', { value: String(s.id), key: s.id }, s.name))]);
    }
    function properties() {
      const state = selectedState.value;
      if (state) return card('State properties', [
        h('label', { for: 'fa-state-name' }, 'Name'),
        h('input', { id: 'fa-state-name', key: state.id, class: 'fa-input', value: state.name, maxlength: 7,
          onChange: (event: Event) => { const input = event.target as HTMLInputElement; rename(state.id, input.value, input); } }),
        h('label', { class: 'fa-check' }, [
          h('input', { type: 'checkbox', checked: machine.value.start === state.id, disabled: machine.value.start === state.id,
            onChange: () => { machine.value.start = state.id; } }), 'Start state (−)'
        ]),
        h('label', { class: 'fa-check' }, [
          h('input', { type: 'checkbox', checked: state.final,
            onChange: (event: Event) => { state.final = (event.target as HTMLInputElement).checked; } }), 'Final state (+)'
        ]),
        h('p', { class: 'fa-muted' }, 'Exactly one outgoing destination per alphabet symbol.'),
        ...machine.value.alphabet.map(letter => h('div', { class: 'fa-property-row', key: letter }, [
          h('code', letter), destination(state.id, letter)
        ])),
        button('Delete state', deleteSelection)
      ]);
      const edge = selection.value;
      if (edge?.kind === 'edge') return card('Transition properties', [
        h('p', nameFor(edge.from) + ' → ' + nameFor(edge.to)),
        ...selectedEdge.value.map(t => h('div', { class: 'fa-property-row', key: t.symbol }, [
          h('code', t.symbol),
          button('Remove', () => {
            setTransition(machine.value, t.from, t.symbol, null);
            if (!selectedEdge.value.length) selection.value = null;
          })
        ])),
        button('Delete connection', deleteSelection),
        button('Edit source state', () => { selection.value = { kind: 'state', id: edge.from }; })
      ]);
      return card('Properties', [h('p', { class: 'fa-muted' }, 'Select a state or transition to edit its properties.')]);
    }
    return () => h('div', { class: ['fa-workspace', leftCollapsed.value && 'fa-left-collapsed', rightCollapsed.value && 'fa-right-collapsed'] }, [
      h('aside', { id: 'fa-tools-sidebar', class: 'fa-sidebar fa-left', hidden: leftCollapsed.value, 'aria-label': 'Components and tools' }, [
        card('Components', [
          ...tools.map(item => button(item.icon + '  ' + item.label, () => chooseTool(item.id), false,
            { key: item.id, class: ['fa-button', 'fa-tool-button', tool.value === item.id && 'fa-tool-active'],
              'aria-pressed': tool.value === item.id, title: item.help })),
          h('p', { class: 'fa-muted' }, tools.find(item => item.id === tool.value)?.help ?? ''),
          ...(tool.value === 'connect' ? [
            h('label', { for: 'fa-connect-symbol' }, 'Transition symbol'),
            h('select', { id: 'fa-connect-symbol', class: 'fa-input', value: symbol.value,
              onChange: (event: Event) => { symbol.value = (event.target as HTMLSelectElement).value; connectFrom.value = null; } },
            machine.value.alphabet.map(letter => h('option', { value: letter, key: letter }, letter))),
            h('p', { role: 'status' }, connectFrom.value === null ? 'Select a source state.' : 'From ' + nameFor(connectFrom.value) + ': select destination.'),
            button('Cancel connection', () => { connectFrom.value = null; }, connectFrom.value === null)
          ] : []),
          button('Place state automatically', placeAutomatically),
          button('Complete with black hole', () => {
            message.value = completeWithSink(machine.value) ? 'All transitions are defined.' : 'No room for another state.';
          }, !missing.value.length),
          button('Delete selection', deleteSelection, selection.value === null)
        ]),
        card('Workspace', [
          button('New automaton', () => reset(false)),
          button('Load example', () => reset(true)),
          h('p', { class: 'fa-muted' }, '24-unit snap grid · Drag states using Select. Drag the background to pan.')
        ])
      ]),
      h('div', { class: 'fa-center' }, [
        h('div', { class: 'fa-canvas-header' }, [
          h('div', { class: 'fa-header-info' }, [
            h('strong', 'Graph'),
            h('span', { class: 'fa-muted' }, machine.value.states.length + ' states · ' + machine.value.transitions.length + ' transitions')
          ]),
          h('div', { class: 'fa-sidebar-controls', role: 'group', 'aria-label': 'Sidebar visibility' }, [
            button(leftCollapsed.value ? 'Show tools' : 'Hide tools', () => { leftCollapsed.value = !leftCollapsed.value; }, false, {
              'aria-controls': 'fa-tools-sidebar', 'aria-expanded': !leftCollapsed.value,
              title: leftCollapsed.value ? 'Expand left sidebar' : 'Collapse left sidebar'
            }),
            button(rightCollapsed.value ? 'Show properties' : 'Hide properties', () => { rightCollapsed.value = !rightCollapsed.value; }, false, {
              'aria-controls': 'fa-properties-sidebar', 'aria-expanded': !rightCollapsed.value,
              title: rightCollapsed.value ? 'Expand right sidebar' : 'Collapse right sidebar'
            })
          ])
        ]),
        h(GraphCanvas, {
          machine: machine.value, tool: tool.value, selection: selection.value,
          connectFrom: connectFrom.value, traceState: activeState.value,
          onState, onEdge, onBackground, onMove, onContextAction
        }),
        h('div', { class: 'fa-canvas-footer', role: 'status' }, message.value || '− start · + final · arrows consume exactly one alphabet symbol'),
        h('section', { class: 'fa-card fa-table-card' }, [
          h('h3', 'Transition table'),
          h('div', { class: 'fa-table-scroll' }, [
            h('table', { class: 'fa-table' }, [
              h('thead', [h('tr', [h('th', { scope: 'col' }, 'State'), ...machine.value.alphabet.map(letter => h('th', { scope: 'col', key: letter }, letter))])]),
              h('tbody', machine.value.states.map(s => h('tr', { key: s.id }, [
                h('th', { scope: 'row' }, button((machine.value.start === s.id ? '− ' : '') + (s.final ? '+ ' : '') + s.name,
                  () => { chooseTool('select'); selection.value = { kind: 'state', id: s.id }; })),
                ...machine.value.alphabet.map(letter => h('td', { key: letter }, [destination(s.id, letter)]))
              ])))
            ])
          ])
        ])
      ]),
      h('aside', { id: 'fa-properties-sidebar', class: 'fa-sidebar fa-right', hidden: rightCollapsed.value, 'aria-label': 'Properties and tests' }, [
        properties(),
        card('Automaton', [
          h('label', { for: 'fa-alphabet' }, 'Alphabet (Σ)'),
          h('input', { id: 'fa-alphabet', class: 'fa-input', maxlength: 64, value: alphabetDraft.value, spellcheck: false,
            onInput: (event: Event) => { alphabetDraft.value = (event.target as HTMLInputElement).value; },
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') applyAlphabet(); } }),
          button('Apply alphabet', applyAlphabet),
          h('p', { role: 'status', class: validation.value.length ? 'fa-warning' : 'fa-valid' },
            validation.value.length ? 'Incomplete automaton' : 'Valid finite automaton'),
          ...validation.value.map(text => h('p', { class: 'fa-muted', key: text }, text)),
          h('p', { class: 'fa-muted' }, 'One start state, zero or more final states, and exactly one transition for each state and symbol. No null or multi-character transitions.')
        ]),
        card('Test word', [
          h('label', { for: 'fa-test-word' }, 'Input (Λ for null word)'),
          h('input', { id: 'fa-test-word', class: 'fa-input', maxlength: 512, value: word.value, placeholder: 'Λ', spellcheck: false,
            onInput: (event: Event) => { word.value = (event.target as HTMLInputElement).value; } }),
          h('p', { role: 'status', class: result.value.error ? 'fa-warning' : result.value.accepted ? 'fa-valid' : 'fa-warning' },
            result.value.error || (result.value.accepted ? 'Accepted' : 'Rejected')),
          ...(!result.value.error ? [
            h('p', { class: 'fa-muted' }, 'Step ' + step.value + ' / ' + result.value.symbols.length + ' · ' + nameFor(result.value.states[step.value])),
            h('div', { class: 'fa-trace-controls' }, [
              button('Reset', () => { step.value = 0; }, step.value === 0),
              button('Previous', () => { step.value--; }, step.value === 0),
              button('Next', () => { step.value++; }, step.value >= result.value.symbols.length)
            ]),
            h('div', { class: 'fa-trace-list' }, result.value.states.map((id, index) =>
              h('button', { type: 'button', key: index, class: ['fa-button', index === step.value && 'fa-tool-active'],
                'aria-current': index === step.value ? 'step' : undefined, onClick: () => { step.value = index; } },
              (index ? result.value.symbols[index - 1] + ' → ' : 'Start: ') + nameFor(id))))
          ] : [])
        ])
      ])
    ]);
  }
});
