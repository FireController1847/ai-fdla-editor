import { computed, defineComponent, h, nextTick, ref, watch, type VNode } from 'vue';
import { PopupDialog } from '../../components/popup-dialog.ts';
import { MAX_ROWS, NULL_WORD, START, summarize, validate, type ProductionRow } from './model.ts';
import { membership } from './membership.ts';
import './context-free-grammar.css';

const examples = [
  { name: 'Simple productions', terminals: 'a', nonterminals: 'S A', rows: [['S', 'A, a'], ['A', 'a']], word: 'a' },
  { name: 'Equal a and b blocks', terminals: 'a b', nonterminals: 'S', rows: [['S', 'aSb, Λ']], word: 'aabb' },
  { name: 'Ambiguous grammar', terminals: 'a', nonterminals: 'S', rows: [['S', 'SS, a']], word: 'aaa' },
  { name: 'Unit and null productions', terminals: 'a b', nonterminals: 'S A B', rows: [['S', 'AB'], ['A', 'aA, Λ'], ['B', 'b']], word: 'aab' }
];

export const ContextFreeGrammar = defineComponent({
  name: 'ContextFreeGrammar',
  setup() {
    const terminals = ref(examples[0].terminals);
    const nonterminals = ref(examples[0].nonterminals);
    const rows = ref<ProductionRow[]>([]);
    let nextId = 1;
    const word = ref(examples[0].word);
    const step = ref(0);
    const selectedRow = ref<number | null>(null);
    const message = ref('');
    const popup = ref<'replace' | 'validation' | null>(null);
    const pendingExample = ref<number | null>(null);
    const exampleIndex = ref(0);
    const validated = computed(() => validate(terminals.value, nonterminals.value, rows.value));
    const analysis = computed(() => validated.value.grammar ? summarize(validated.value.grammar) : null);
    const result = computed(() => validated.value.grammar ? membership(validated.value.grammar, word.value) : null);
    const currentStep = computed(() => result.value?.steps[step.value]);
    watch(result, () => { step.value = 0; });

    function load(index: number | null): void {
      const example = index === null ? null : examples[index];
      terminals.value = example?.terminals ?? 'a b';
      nonterminals.value = example?.nonterminals ?? START;
      rows.value = (example?.rows ?? [['S', '']]).map(([lhs, rhs]) => ({ id: nextId++, lhs, rhs }));
      word.value = example?.word ?? '';
      selectedRow.value = null;
      message.value = '';
      step.value = 0;
      popup.value = null;
    }
    load(0);

    function requestLoad(index: number | null): void {
      pendingExample.value = index;
      popup.value = 'replace';
    }
    function focusRow(id: number): void {
      selectedRow.value = id;
      void nextTick(() => document.getElementById('cfg-rhs-' + id)?.focus());
    }
    function addRow(): void {
      if (rows.value.length >= MAX_ROWS) return;
      const candidates = Array.from(nonterminals.value.replace(/[\s,]/gu, ''));
      const lhs = candidates.find(s => !rows.value.some(row => row.lhs === s)) ?? START;
      const row = { id: nextId++, lhs, rhs: '' };
      rows.value.push(row);
      focusRow(row.id);
    }
    function removeRow(id: number): void {
      rows.value = rows.value.filter(row => row.id !== id);
      if (selectedRow.value === id) selectedRow.value = null;
    }
    function insertNull(row: ProductionRow): void {
      const el = document.getElementById('cfg-rhs-' + row.id);
      if (!(el instanceof HTMLInputElement)) return;
      const start = el.selectionStart ?? row.rhs.length, end = el.selectionEnd ?? start;
      row.rhs = row.rhs.slice(0, start) + NULL_WORD + row.rhs.slice(end);
      void nextTick(() => { el.focus(); el.setSelectionRange(start + 1, start + 1); });
    }
    function locate(index: number): void {
      const issue = validated.value.issues[index];
      if (!issue) return;
      popup.value = null;
      if (issue.rowId !== undefined) focusRow(issue.rowId);
      else if (issue.field) {
        const id = 'cfg-' + issue.field;
        void nextTick(() => document.getElementById(id)?.focus());
      }
    }

    const button = (label: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'cfg-button', disabled, onClick: action, ...extra }, label);
    const card = (heading: string, children: (VNode | null)[]) =>
      h('section', { class: 'cfg-card' }, [h('h3', heading), ...children]);

    function symbolField(label: string, field: 'terminals' | 'nonterminals', value: string, update: (value: string) => void) {
      const errors = validated.value.issues.filter(issue => issue.field === field);
      return h('div', { class: 'cfg-field' }, [
        h('label', { for: 'cfg-' + field }, label),
        h('input', { id: 'cfg-' + field, class: ['cfg-input', errors.length && 'cfg-invalid'], value, maxlength: 128, spellcheck: false,
          'aria-invalid': errors.length > 0, 'aria-describedby': errors.length ? 'cfg-' + field + '-error' : undefined,
          onInput: (event: Event) => update((event.target as HTMLInputElement).value) }),
        errors.length ? h('p', { class: 'cfg-warning', id: 'cfg-' + field + '-error' }, errors.map(issue => issue.message).join(' ')) : null
      ]);
    }
    function productionRow(row: ProductionRow) {
      const errors = validated.value.issues.filter(issue => issue.rowId === row.id);
      return h('div', { key: row.id, class: ['cfg-production', errors.length && 'cfg-production-invalid',
        currentStep.value?.rowId === row.id && 'cfg-production-trace', selectedRow.value === row.id && 'cfg-production-selected'] }, [
        h('div', { class: 'cfg-production-fields' }, [
          h('input', { class: 'cfg-input cfg-lhs', value: row.lhs, maxlength: 2, spellcheck: false, 'aria-label': 'Production left side',
            onFocus: () => { selectedRow.value = row.id; },
            onInput: (event: Event) => { row.lhs = (event.target as HTMLInputElement).value; } }),
          h('span', { class: 'cfg-arrow', 'aria-hidden': 'true' }, '→'),
          h('input', { id: 'cfg-rhs-' + row.id, class: 'cfg-input cfg-rhs', value: row.rhs, maxlength: 512, spellcheck: false,
            'aria-label': 'Alternatives for ' + (row.lhs || 'production'), placeholder: 'aA, b, Λ', 'aria-invalid': errors.length > 0,
            'aria-describedby': errors.length ? 'cfg-row-error-' + row.id : undefined,
            onFocus: () => { selectedRow.value = row.id; },
            onInput: (event: Event) => { row.rhs = (event.target as HTMLInputElement).value; },
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') { event.preventDefault(); addRow(); } } }),
          button(NULL_WORD, () => insertNull(row), false, { class: 'cfg-button cfg-icon-button', title: 'Insert null word', 'aria-label': 'Insert null word' }),
          button('×', () => removeRow(row.id), false, { class: 'cfg-button cfg-icon-button cfg-delete', title: 'Delete production', 'aria-label': 'Delete production' })
        ]),
        errors.length ? h('p', { id: 'cfg-row-error-' + row.id, class: 'cfg-warning cfg-row-error' }, [...new Set(errors.map(issue => issue.message))].join(' ')) : null
      ]);
    }
    function testCard() {
      const tested = result.value;
      const steps = tested?.steps ?? [];
      const status = tested?.status ?? 'invalid';
      return card('Test word', [
        h('input', { class: 'cfg-input cfg-word', value: word.value, maxlength: 128, placeholder: 'Λ', spellcheck: false, 'aria-label': 'Word to test',
          onInput: (event: Event) => { word.value = (event.target as HTMLInputElement).value; } }),
        h('p', { class: ['cfg-test-status', status === 'accepted' ? 'cfg-valid' : status === 'rejected' ? 'cfg-warning' : 'cfg-muted'], role: 'status' },
          tested?.message ?? 'Resolve grammar errors first.'),
        h('div', { class: 'cfg-trace-controls' }, [
          button('↺', () => { step.value = 0; }, !steps.length || step.value === 0, { title: 'Reset derivation', 'aria-label': 'Reset derivation' }),
          button('←', () => { step.value--; }, step.value === 0, { title: 'Previous step', 'aria-label': 'Previous step' }),
          h('span', { class: 'cfg-muted cfg-step-count' }, steps.length ? step.value + ' / ' + (steps.length - 1) : '— / —'),
          button('→', () => { step.value++; }, !steps.length || step.value >= steps.length - 1, { title: 'Next step', 'aria-label': 'Next step' })
        ]),
        h('div', { class: 'cfg-current-form', 'aria-live': 'polite' }, [
          h('code', currentStep.value?.form ?? '—'),
          h('p', { class: 'cfg-muted' }, currentStep.value?.production || 'Leftmost derivation')
        ]),
        tested?.truncated ? h('p', { class: 'cfg-muted' }, 'Accepted; the displayed derivation reached its display limit.') : null,
        steps.length ? h('ol', { class: 'cfg-derivation', 'aria-label': 'Leftmost derivation' }, steps.map((item, index) =>
          h('li', { key: index }, [h('button', { type: 'button', class: ['cfg-derivation-step', step.value === index && 'cfg-step-active'],
            'aria-current': step.value === index ? 'step' : undefined, onClick: () => { step.value = index; } }, [
            h('span', { class: 'cfg-muted' }, index === 0 ? 'Start' : '⇒'),
            h('code', item.form)
          ])]))) : null
      ]);
    }
    function analysisCard() {
      const data = analysis.value;
      const line = (label: string, value: string[] | undefined) => h('div', { class: 'cfg-analysis-row' }, [
        h('span', label), h('code', value?.length ? value.join(', ') : '—')
      ]);
      return card('Grammar analysis', [
        h('p', { class: 'cfg-muted' }, data ? (data.empty ? 'Language is empty.' : 'Language is nonempty.') : 'Resolve grammar errors first.'),
        line('Nullable', data?.nullable), line('Unproductive', data?.unproductive), line('Unreachable', data?.unreachable)
      ]);
    }
    function renderPopup() {
      if (!popup.value) return null;
      const validation = popup.value === 'validation';
      return h(PopupDialog, { title: validation ? 'Grammar validation' : 'Replace grammar?', headingId: 'cfg-dialog-heading', width: 440,
        onClose: () => { popup.value = null; } }, { default: () => h('div', { class: 'cfg-dialog-body' }, validation ? [
          ...(validated.value.issues.length ? validated.value.issues.map((issue, index) => h('div', { class: 'cfg-issue-row', key: index }, [
            h('span', (issue.rowId !== undefined ? 'Production ' + (rows.value.findIndex(row => row.id === issue.rowId) + 1) + ': ' : '') + issue.message),
            issue.rowId !== undefined || issue.field ? button('Locate', () => locate(index)) : null
          ])) : [h('p', { class: 'cfg-valid' }, 'All structural checks pass.')])
        ] : [
          h('p', 'This replaces the current in-memory grammar.'),
          h('div', { class: 'cfg-inline' }, [button('Cancel', () => { popup.value = null; }), button('Replace', () => load(pendingExample.value))])
        ]) });
    }

    return () => h('div', { class: 'cfg-workspace' }, [
      h('div', { class: 'cfg-main' }, [
        card('Grammar', [
          h('div', { class: 'cfg-symbols' }, [
            symbolField('Terminals (Σ)', 'terminals', terminals.value, value => { terminals.value = value; }),
            symbolField('Nonterminals', 'nonterminals', nonterminals.value, value => { nonterminals.value = value; })
          ]),
          h('p', { class: 'cfg-muted' }, 'S is the start symbol. Separate individual symbols with spaces or commas.')
        ]),
        card('Productions', [
          h('div', { class: 'cfg-toolbar' }, [
            h('span', { class: 'cfg-muted' }, rows.value.length + ' rows · ' + (validated.value.grammar?.productions.length ?? '—') + ' distinct alternatives'),
            button(validated.value.issues.length ? '⚠ Check grammar' : '✓ Valid', () => { popup.value = 'validation'; }, false,
              { class: ['cfg-button', 'cfg-validation', validated.value.issues.length ? 'cfg-warning' : 'cfg-valid'] })
          ]),
          h('p', { class: 'cfg-muted' }, 'One nonterminal on the left; comma-separated alternatives on the right. Use Λ for the empty word.'),
          h('div', { class: 'cfg-production-list' }, rows.value.map(productionRow)),
          button('+ Add production', addRow, rows.value.length >= MAX_ROWS, { class: 'cfg-button cfg-add' }),
          h('p', { class: 'cfg-muted', role: 'status' }, message.value || 'Enter adds another production row.')
        ])
      ]),
      h('aside', { class: 'cfg-sidebar', 'aria-label': 'Grammar tools and tests' }, [
        testCard(), analysisCard(),
        card('Workspace', [
          h('select', { class: 'cfg-input', value: String(exampleIndex.value), 'aria-label': 'Choose example grammar',
            onChange: (event: Event) => { exampleIndex.value = Number((event.target as HTMLSelectElement).value); } },
            examples.map((example, index) => h('option', { value: String(index), key: index }, example.name))),
          h('div', { class: 'cfg-inline' }, [button('Load example', () => requestLoad(exampleIndex.value)), button('New', () => requestLoad(null))])
        ])
      ]),
      renderPopup()
    ]);
  }
});
