import { computed, defineComponent, h, nextTick, ref, watch, type VNode } from 'vue';
import { WorkspaceDialog } from '../../components/workspace/workspace-dialog.ts';
import { useDraft } from '../../components/workspace/use-draft.ts';
import { downloadDocument } from '../../components/workspace/document.ts';
import { PopupDialog } from '../../components/popup-dialog.ts';
import { MAX_ROWS, NULL_WORD, START, summarize, validate, type ProductionRow } from './model.ts';
import { decodeCfg, type CfgDocument } from './document.ts';
import { membership } from './membership.ts';
import { renderTree } from './tree-preview.ts';
import '../../components/graph/graph.css';
import './context-free-grammar.css';

const examples = [
  { name: 'Simple productions', rows: [['S', 'A, a'], ['A', 'a']], word: 'a' },
  { name: 'aⁿbⁿ — Equal a and b blocks', rows: [['S', 'aSb, Λ']], word: 'aabb' },
  { name: 'One or more a (left recursion)', rows: [['S', 'Sa, a']], word: 'aaaaaaa' },
  { name: 'Ambiguous grammar', rows: [['S', 'SS, a']], word: 'aaa' },
  { name: 'Unit and null productions', rows: [['S', 'AB'], ['A', 'aA, Λ'], ['B', 'b']], word: 'aab' }
];

export const ContextFreeGrammar = defineComponent({
  name: 'ContextFreeGrammar',
  setup() {
    const rows = ref<ProductionRow[]>([]);
    let nextId = 1;
    const word = ref(examples[0].word);
    const step = ref(0);
    const derivationIndex = ref(0);
    const selectedRow = ref<number | null>(null);
    const message = ref('');
    const leftCollapsed = ref(false), rightCollapsed = ref(false);
    const popup = ref<'new' | 'example' | 'load' | 'validation' | 'tree' | null>(null);
    const validated = computed(() => validate(rows.value));
    const analysis = computed(() => validated.value.grammar ? summarize(validated.value.grammar) : null);
    const result = computed(() => validated.value.grammar ? membership(validated.value.grammar, word.value) : null);
    const selectedDerivation = computed(() => result.value?.derivations[derivationIndex.value]);
    const currentStep = computed(() => selectedDerivation.value?.steps[step.value]);
    watch(result, () => { step.value = 0; derivationIndex.value = 0; });

    function load(index: number | null): void {
      const example = index === null ? null : examples[index];
      rows.value = (example?.rows ?? [['S', '']]).map(([lhs, rhs]) => ({ id: nextId++, lhs, rhs }));
      word.value = example?.word ?? '';
      selectedRow.value = null;
      message.value = '';
      step.value = 0;
      popup.value = null;
    }
    load(0);

    function encode() { return decodeCfg({ format:'fdla-editor.workspace', version:1, kind:'cfg', rows:rows.value }); }
    function hydrate(value: CfgDocument) { rows.value = value.rows; nextId = rows.value.length + 1; selectedRow.value = null; step.value = 0; derivationIndex.value = 0; }
    const draft = useDraft('context-free-grammar', rows, encode, decodeCfg, hydrate);
    function saveFile() { try { downloadDocument(encode(), 'context-free-grammar.json'); message.value = 'JSON export requested.'; } catch(e) { message.value = e instanceof Error ? e.message : String(e); } }
    function focusRow(id: number): void {
      selectedRow.value = id;
      void nextTick(() => document.getElementById('cfg-rhs-' + id)?.focus());
    }
    function addRow(): void {
      if (rows.value.length >= MAX_ROWS) return;
      const candidates = [...validated.value.nonterminals, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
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
    }

    const button = (label: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'cfg-button', disabled, onClick: action, ...extra }, label);
    const card = (heading: string, children: (VNode | null)[]) =>
      h('section', { class: 'cfg-card' }, [h('h3', heading), ...children]);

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
    function derivationPicker() {
      const tested = result.value;
      if (!tested?.derivations.length) return null;
      const count = tested.derivations.length;
      return h('div', { class: 'cfg-field' }, [
        h('p', { class: 'cfg-muted' }, count > 1 ? 'Multiple derivations · ' + (tested.exhaustive ? '' : 'at least ') + count + ' found' : tested.exhaustive ? 'One derivation' : 'One derivation found; others may exist.'),
        h('select', { class: 'cfg-input', 'aria-label': 'Select derivation', value: String(derivationIndex.value), disabled: count === 1,
          onChange: (e: Event) => { derivationIndex.value = Number((e.target as HTMLSelectElement).value); step.value = 0; } },
          tested.derivations.map((_, i) => h('option', { value: String(i), key: i }, 'Derivation ' + (i + 1))))
      ]);
    }
    function testCard() {
      const tested = result.value;
      const steps = selectedDerivation.value?.steps ?? [];
      const status = tested?.status ?? 'invalid';
      return card('Test word', [
        h('input', { class: 'cfg-input cfg-word', value: word.value, maxlength: 128, placeholder: 'Λ', spellcheck: false, 'aria-label': 'Word to test',
          onInput: (event: Event) => { word.value = (event.target as HTMLInputElement).value; } }),
        h('p', { class: ['cfg-test-status', status === 'accepted' ? 'cfg-valid' : status === 'rejected' ? 'cfg-warning' : 'cfg-muted'], role: 'status' },
          tested?.message ?? 'Resolve grammar errors first.'),
        derivationPicker(),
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
        selectedDerivation.value?.truncated ? h('p', { class: 'cfg-muted' }, 'Accepted; the displayed derivation reached its display limit.') : null,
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
      if (popup.value === 'new' || popup.value === 'example' || popup.value === 'load') return h(WorkspaceDialog, { action: popup.value, headingId: 'cfg-workspace-dialog', examples: examples.map(e => ({ name:e.name, description:e.rows.map(([lhs,rhs])=>lhs+' → '+rhs).join('; ') })), decode:decodeCfg, onNew:()=>load(null), onExample:(i:number)=>load(i), onLoad:(value:object)=>hydrate(value as CfgDocument), onClose:()=>{popup.value=null;} });
      if (popup.value === 'tree') return h(PopupDialog, { title: 'Derivation tree', headingId: 'cfg-tree-heading', width: 1000, onClose: () => { popup.value = null; } }, {
        default: () => h('div', { class: 'cfg-dialog-body' }, [derivationPicker(), selectedDerivation.value ? renderTree(selectedDerivation.value.tree) : h('p', 'Test an accepted word to display its tree.')])
      });
      return h(PopupDialog, { title: 'Grammar validation', headingId: 'cfg-dialog-heading', width: 440,
        onClose: () => { popup.value = null; } }, { default: () => h('div', { class: 'cfg-dialog-body' }, [
          ...(validated.value.issues.length ? validated.value.issues.map((issue, index) => h('div', { class: 'cfg-issue-row', key: index }, [
            h('span', (issue.rowId !== undefined ? 'Production ' + (rows.value.findIndex(row => row.id === issue.rowId) + 1) + ': ' : '') + issue.message),
            issue.rowId !== undefined ? button('Locate', () => locate(index)) : null
          ])) : [h('p', { class: 'cfg-valid' }, 'All structural checks pass.')])
        ]) });
    }

    return () => !draft.ready.value ? h('p', { role:'status' }, 'Restoring local grammar…') : h('div', { class: ['graph-workspace','cfg-workspace',leftCollapsed.value && 'graph-left-collapsed',rightCollapsed.value && 'graph-right-collapsed'] }, [
      h('aside', { class: 'graph-sidebar graph-left cfg-sidebar', inert: leftCollapsed.value, 'aria-hidden': leftCollapsed.value, 'aria-label': 'Grammar tools and workspace' }, [
        card('Tools', [button('+ Add production',addRow,rows.value.length >= MAX_ROWS), h('p',{class:'cfg-muted'},'Enter adds another row. Λ inserts the null word.')]),
        card('Workspace', [button('New',()=>{popup.value='new';}),button('Save',saveFile),button('Load',()=>{popup.value='load';}),button('Example',()=>{popup.value='example';}),h('p',{role:'status',class:draft.status.value==='error'?'cfg-warning':'cfg-muted'},draft.status.value==='error'?draft.error.value:draft.status.value==='saving'?'Saving locally…':'✓ Saved locally')]),
        analysisCard()
      ]),
      h('div', { class: 'graph-center cfg-main' }, [
        h('div',{class:'graph-canvas-header'},[h('strong','Grammar'),h('div',{class:'graph-sidebar-controls'},[button(validated.value.issues.length?'⚠ Check grammar':'✓ Valid',()=>{popup.value='validation';},false,{class:['cfg-button','cfg-validation',validated.value.issues.length?'cfg-warning':'cfg-valid']}),button('Tree',()=>{popup.value='tree';},!selectedDerivation.value,{title:'Preview selected derivation tree'}),button(leftCollapsed.value?'Show tools':'Hide tools',()=>{leftCollapsed.value=!leftCollapsed.value;}),button(rightCollapsed.value?'Show details':'Hide details',()=>{rightCollapsed.value=!rightCollapsed.value;})])]),
        card('Productions', [
          h('div', { class: 'cfg-toolbar' }, [
            h('span', { class: 'cfg-muted' }, rows.value.length + ' rows · ' + (validated.value.grammar?.productions.length ?? '—') + ' distinct alternatives')
          ]),
          h('p', { class: 'cfg-muted' }, 'S starts the grammar. Uppercase letters are nonterminals; other letters and digits are terminals. Commas separate alternatives; use Λ for the empty word.'),
          h('div', { class: 'cfg-production-list' }, rows.value.map(productionRow)),
          button('+ Add production', addRow, rows.value.length >= MAX_ROWS, { class: 'cfg-button cfg-add' }),
          h('p', { class: 'cfg-muted', role: 'status' }, message.value || 'Enter adds another production row.')
        ])
      ]),
      h('aside', { class: 'graph-sidebar graph-right cfg-sidebar', inert: rightCollapsed.value, 'aria-hidden': rightCollapsed.value, 'aria-label': 'Grammar details and tests' }, [
        card('Inferred symbols', [
          h('p', { class: 'cfg-muted' }, 'Terminals (Σ)'),
          h('code', validated.value.terminals.join(', ') || '∅'),
          h('p', { class: 'cfg-muted' }, 'Nonterminals'),
          h('code', validated.value.nonterminals.join(', '))
        ]),
        testCard()
      ]),
      renderPopup()
    ]);
  }
});
