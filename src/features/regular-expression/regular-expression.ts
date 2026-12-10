import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { EMPTY_WORD, parseAlphabet, parseExpression, type Expression } from './expression.ts';
import { accepts, compileExpression, enumerate } from './matcher.ts';
import { renderExpressionTree } from './expression-tree.ts';
import { WorkspaceDialog } from '../../components/workspace/workspace-dialog.ts';
import { PopupDialog } from '../../components/popup-dialog.ts';
import '../../components/graph/graph.css';
import './regular-expression.css';

const examples = [
  { label: 'Ends in a', source: '(a+b)*a' },
  { label: 'Contains aa', source: '(a+b)*aa(a+b)*' },
  { label: 'Alternating ab pairs', source: '(ab)*' },
  { label: 'Null word or ab', source: 'Λ+ab' }
];

interface TestWord { id: number; word: string }

export const RegularExpression = defineComponent({
  name: 'RegularExpression',
  setup() {
    const popup = ref<'example' | 'new' | 'validation' | 'tree' | null>(null);
    const leftCollapsed = ref(false), rightCollapsed = ref(false);
    const alphabetText = ref('ab');
    const source = ref('(a+b)*a');
    const editor = ref<HTMLTextAreaElement | null>(null);
    const selection = { start: source.value.length, end: source.value.length };
    const tests = ref<TestWord[]>([
      { id: 1, word: '' }, { id: 2, word: 'a' },
      { id: 3, word: 'aba' }, { id: 4, word: 'abb' }
    ]);
    let nextTestId = 5;
    const maxLength = ref(3);
    const alphabet = computed(() => {
      try { return { symbols: parseAlphabet(alphabetText.value), error: '' }; }
      catch (error) { return { symbols: [], error: error instanceof Error ? error.message : String(error) }; }
    });
    const parsed = computed(() => {
      if (alphabet.value.error) return { tree: null, error: 'Resolve the alphabet first.' };
      try { return { tree: parseExpression(source.value, alphabet.value.symbols), error: '' }; }
      catch (error) { return { tree: null, error: error instanceof Error ? error.message : String(error) }; }
    });
    const machine = computed(() => parsed.value.tree ? compileExpression(parsed.value.tree) : null);
    const preview = computed(() => machine.value
      ? enumerate(machine.value, alphabet.value.symbols, maxLength.value) : null);

    function rememberSelection(): void {
      if (!editor.value) return;
      selection.start = editor.value.selectionStart;
      selection.end = editor.value.selectionEnd;
    }
    function focusSelection(start: number, end = start): void {
      selection.start = start;
      selection.end = end;
      void nextTick(() => {
        editor.value?.focus();
        editor.value?.setSelectionRange(start, end);
      });
    }
    function insert(text: string, wrap = false): void {
      const start = Math.min(selection.start, source.value.length);
      const end = Math.min(selection.end, source.value.length);
      const selected = source.value.slice(start, end);
      const inserted = wrap ? '(' + selected + ')' : text;
      const updated = source.value.slice(0, start) + inserted + source.value.slice(end);
      if (updated.length > 512) return;
      source.value = updated;
      if (wrap && !selected) focusSelection(start + 1);
      else focusSelection(start + inserted.length);
    }
    function chooseExample(value: string): void {
      alphabetText.value = 'ab';
      source.value = value;
      focusSelection(value.length);
    }
    function selectNode(node: Expression): void {
      focusSelection(node.start, node.end);
    }
    function resultFor(word: string): { label: string; style: string } {
      if (!machine.value) return { label: 'Not evaluated', style: 'neutral' };
      const actual = word === 'Λ' || word === 'ʌ' ? '' : word;
      if (Array.from(actual).some(symbol => !alphabet.value.symbols.includes(symbol))) {
        return { label: 'Outside alphabet', style: 'neutral' };
      }
      return accepts(machine.value, actual)
        ? { label: 'Accepted', style: 'accepted' }
        : { label: 'Rejected', style: 'rejected' };
    }
    const button = (label: string, action: () => void, disabled = false, extra: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'graph-button', onClick: action, disabled, ...extra }, label);
    function tree(inDialog = false) {
      return parsed.value.tree
        ? h('div', { class: 're-tree-scroll', tabindex: 0, 'aria-label': 'Scrollable expression structure' }, [
          h('ul', { class: 're-tree' }, [renderExpressionTree(parsed.value.tree, node => {
            if (inDialog) popup.value = null;
            selectNode(node);
          })])
        ])
        : h('p', { class: 'graph-muted re-empty-tree' }, 'Enter a valid expression to see its structure.');
    }
    function dialog() {
      const action = popup.value;
      if (!action) return null;
      if (action === 'example' || action === 'new') return h(WorkspaceDialog, {
        action, headingId: 're-workspace-dialog', persistent: false,
        examples: examples.map(e => ({ name: e.label, description: e.source })),
        onExample: (i: number) => chooseExample(examples[i].source),
        onNew: () => { source.value = ''; focusSelection(0); },
        onClose: () => { popup.value = null; }
      });
      return h(PopupDialog, {
        title: action === 'tree' ? 'Expression structure' : 'Expression validation',
        headingId: 're-preview-dialog', width: action === 'tree' ? 1000 : 440,
        onClose: () => { popup.value = null; }
      }, { default: () => h('div', { class: ['graph-dialog-body', action === 'tree' && 're-dialog-tree'] },
        action === 'tree' ? [h('p', { class: 'graph-muted' }, 'Select a node to highlight its subexpression.'), tree(true)] :
        [h('p', { class: parsed.value.error ? 'graph-warning' : 'graph-valid' }, alphabet.value.error || parsed.value.error || 'All structural checks pass.'),
          parsed.value.error ? button(alphabet.value.error ? 'Edit alphabet' : 'Edit expression', () => {
            popup.value = null;
            if (alphabet.value.error) { leftCollapsed.value = false; void nextTick(() => document.getElementById('re-alphabet')?.focus()); }
            else focusSelection(selection.start, selection.end);
          }) : null]) });
    }
    return () => h('div', { class: ['graph-workspace', 're-workspace', leftCollapsed.value && 'graph-left-collapsed', rightCollapsed.value && 'graph-right-collapsed'] }, [
      h('aside', { class: 'graph-sidebar graph-left', inert: leftCollapsed.value, 'aria-hidden': leftCollapsed.value, 'aria-label': 'Expression tools and workspace' }, [
        h('section', { class: 'graph-card' }, [
          h('h3', 'Tools'),
          h('label', { for: 're-alphabet' }, 'Alphabet (Σ)'),
          h('input', { id: 're-alphabet', class: 'graph-input', value: alphabetText.value, maxlength: 64, spellcheck: false,
            'aria-describedby': 're-alphabet-help re-alphabet-error', 'aria-invalid': !!alphabet.value.error,
            onInput: (event: Event) => { alphabetText.value = (event.target as HTMLInputElement).value; } }),
          h('p', { id: 're-alphabet-help', class: 'graph-muted' }, 'Individual letters or digits.'),
          h('p', { id: 're-alphabet-error', class: 'graph-warning re-error', role: 'status' }, alphabet.value.error),
          h('div', { class: 're-palette', role: 'group', 'aria-label': 'Alphabet symbols' },
            alphabet.value.symbols.map(symbol => button(symbol, () => insert(symbol), false, { title: 'Insert ' + symbol }))),
          h('div', { class: 're-operator-list', role: 'group', 'aria-label': 'Expression operators' }, [
            button('Λ  Null word', () => insert(EMPTY_WORD)),
            button('+  Union', () => insert('+')),
            button('*  Kleene closure', () => insert('*')),
            button('⁺  Positive closure', () => insert('⁺')),
            button('( )  Group selection', () => insert('', true))
          ])
        ]),
        h('section', { class: 'graph-card' }, [
          h('h3', 'Workspace'),
          button('New', () => { popup.value = 'new'; }),
          button('Example', () => { popup.value = 'example'; }),
          h('p', { class: 'graph-muted' }, 'Expression and tests remain in memory.')
        ])
      ]),
      h('div', { class: 'graph-center re-center', 'aria-label': 'Expression editor' }, [
        h('div', { class: 'graph-canvas-header' }, [
          h('strong', 'Expression'),
          h('div', { class: 'graph-sidebar-controls' }, [
            button(parsed.value.error ? '⚠ Check expression' : '✓ Valid', () => { popup.value = 'validation'; }, false,
              { class: ['graph-button', parsed.value.error ? 'graph-warning' : 'graph-valid'] }),
            button('Tree', () => { popup.value = 'tree'; }, !parsed.value.tree, { title: 'Preview expression tree' }),
            button(leftCollapsed.value ? 'Show tools' : 'Hide tools', () => { leftCollapsed.value = !leftCollapsed.value; }),
            button(rightCollapsed.value ? 'Show details' : 'Hide details', () => { rightCollapsed.value = !rightCollapsed.value; })
          ])
        ]),
        h('div', { class: 're-center-body' }, [
          h('label', { for: 're-source', class: 're-source-label' }, 'Regular expression'),
          h('textarea', { id: 're-source', ref: editor, class: ['graph-input', 're-source', parsed.value.error && 'graph-missing'],
            value: source.value, rows: 3, maxlength: 512, spellcheck: false,
            'aria-describedby': 're-source-help re-validation', 'aria-invalid': !!parsed.value.error,
            onInput: (event: Event) => { source.value = (event.target as HTMLTextAreaElement).value; rememberSelection(); },
            onSelect: rememberSelection, onClick: rememberSelection, onKeyup: rememberSelection, onBlur: rememberSelection }),
          h('p', { id: 're-source-help', class: 'graph-muted' }, 'Closure, concatenation, then union. Concatenation is implicit.'),
          h('p', { id: 're-validation', role: 'status', class: parsed.value.error ? 'graph-warning' : 'graph-valid' }, parsed.value.error || 'Valid regular expression'),
          h('section', { class: 're-structure', 'aria-labelledby': 're-tree-heading' }, [
            h('h3', { id: 're-tree-heading' }, 'Expression structure'),
            h('p', { class: 'graph-muted' }, 'Select a node to highlight its subexpression.'),
            tree()
          ])
        ]),
        h('div', { class: 'graph-canvas-footer' }, [h('span', 'Formal language notation · ' + source.value.length + ' / 512 characters')])
      ]),
      h('aside', { class: 'graph-sidebar graph-right', inert: rightCollapsed.value, 'aria-hidden': rightCollapsed.value, 'aria-label': 'Expression details and tests' }, [
        h('section', { class: 'graph-card' }, [
          h('h3', 'Expression overview'),
          h('p', { class: 'graph-muted' }, 'Σ = ' + (alphabet.value.symbols.join(', ') || '∅')),
          h('p', { class: parsed.value.error ? 'graph-warning' : 'graph-valid' }, parsed.value.error ? 'Check expression' : '✓ Valid')
        ]),
        h('section', { class: 'graph-card', 'aria-labelledby': 're-test-heading' }, [
          h('h3', { id: 're-test-heading' }, 'Test words'),
          h('p', { class: 'graph-muted' }, 'Empty field or Λ = null word.'),
          h('div', { class: 're-tests' }, tests.value.map((test, index) => {
            const result = resultFor(test.word);
            return h('div', { class: 're-test-row', key: test.id }, [
              h('input', { id: 're-test-' + test.id, class: 'graph-input re-word', value: test.word, maxlength: 512,
                placeholder: 'Λ', spellcheck: false, 'aria-label': 'Test word ' + (index + 1),
                onInput: (event: Event) => { test.word = (event.target as HTMLInputElement).value; } }),
              button('×', () => { tests.value = tests.value.filter(item => item.id !== test.id); }, false, { title: 'Remove test word ' + (index+1), 'aria-label': 'Remove test word ' + (index+1) }),
              h('span', { class: ['re-result', 're-' + result.style], role: 'status' }, result.label)
            ]);
          })),
          button('Add word', () => { const id = nextTestId++; tests.value.push({ id, word: '' }); void nextTick(() => document.getElementById('re-test-' + id)?.focus()); }, tests.value.length >= 32)
        ]),
        h('section', { class: 'graph-card', 'aria-labelledby': 're-language-heading' }, [
          h('h3', { id: 're-language-heading' }, 'Language preview'),
          h('label', { for: 're-max-length' }, 'Maximum word length: ' + maxLength.value),
          h('input', { id: 're-max-length', type: 'range', min: 0, max: 6, step: 1, value: maxLength.value,
            onInput: (event: Event) => { maxLength.value = Number((event.target as HTMLInputElement).value); } }),
          h('p', { class: 'graph-muted' }, 'Bounded preview, not a finiteness test.'),
          preview.value ? h('div', { class: 're-preview' }, [
            h('p', { class: 'graph-muted', role: 'status' }, preview.value.words.length + ' displayed' + (preview.value.truncated ? ' (limit reached)' : '')),
            h('div', { class: 're-word-list' }, preview.value.words.map(word => h('code', { key: word, class: 're-word-chip' }, word || EMPTY_WORD))),
            !preview.value.words.length ? h('p', { class: 'graph-muted' }, 'No accepted words within this preview.') : null
          ]) : h('p', { class: 'graph-muted' }, 'Enter a valid expression.')
        ])
      ]),
      dialog()
    ]);
  }
});
