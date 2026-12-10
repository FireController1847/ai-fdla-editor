import { computed, defineComponent, h, nextTick, ref } from 'vue';
import { EMPTY_WORD, parseAlphabet, parseExpression, type Expression } from './expression.ts';
import { accepts, compileExpression, enumerate } from './matcher.ts';
import { renderExpressionTree } from './expression-tree.ts';
import { WorkspaceDialog } from '../../components/workspace/workspace-dialog.ts';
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
    const exampleOpen = ref(false);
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
    const toolButton = (text: string, title: string, action: () => void, disabled = false) =>
      h('button', { type: 'button', class: 're-button', title, onClick: action, disabled }, text);

    return () => h('div', { class: 're-workspace' }, [
      h('div', { class: 're-editor-column' }, [
        h('section', { class: 're-card', 'aria-labelledby': 're-construction-heading' }, [
          h('h3', { id: 're-construction-heading' }, 'Expression builder'),
          h('label', { for: 're-alphabet' }, 'Alphabet (Σ)'),
          h('input', {
            id: 're-alphabet', class: 're-input', value: alphabetText.value,
            maxlength: 64, spellcheck: false,
            'aria-describedby': 're-alphabet-help re-alphabet-error',
            'aria-invalid': !!alphabet.value.error,
            onInput: (event: Event) => { alphabetText.value = (event.target as HTMLInputElement).value; }
          }),
          h('p', { id: 're-alphabet-help', class: 're-muted' }, 'Individual letters or digits, with optional spaces or commas.'),
          h('p', { id: 're-alphabet-error', class: 're-error', role: 'status' }, alphabet.value.error),
          h('div', { class: 're-palette', role: 'group', 'aria-label': 'Insert expression symbols' }, [
            ...alphabet.value.symbols.map(symbol => toolButton(symbol, 'Insert ' + symbol, () => insert(symbol))),
            toolButton(EMPTY_WORD, 'Null word', () => insert(EMPTY_WORD)),
            toolButton('+', 'Union', () => insert('+')),
            toolButton('*', 'Kleene closure', () => insert('*')),
            toolButton('⁺', 'Positive closure', () => insert('⁺')),
            toolButton('( )', 'Group selection or insert parentheses', () => insert('', true))
          ]),
          h('label', { for: 're-source' }, 'Regular expression'),
          h('textarea', {
            id: 're-source', ref: editor, class: 're-input re-source', value: source.value,
            rows: 3, maxlength: 512, spellcheck: false,
            'aria-describedby': 're-source-help re-validation',
            'aria-invalid': !!parsed.value.error,
            onInput: (event: Event) => {
              source.value = (event.target as HTMLTextAreaElement).value;
              rememberSelection();
            },
            onSelect: rememberSelection, onClick: rememberSelection,
            onKeyup: rememberSelection, onBlur: rememberSelection
          }),
          h('p', { id: 're-source-help', class: 're-muted' },
            'Precedence: closure, concatenation, then union. Concatenation is written by placing expressions next to each other.'),
          h('p', { id: 're-validation', role: 'status', class: parsed.value.error ? 're-error' : 're-valid' },
            parsed.value.error || 'Valid regular expression'),
          h('div', { class: 're-palette', role: 'group', 'aria-label': 'Example expressions' }, [
            toolButton('Example', 'Choose example expression', () => { exampleOpen.value = true; }),
            toolButton('Clear', 'Clear expression', () => { source.value = ''; focusSelection(0); })
          ])
        ]),
        h('section', { class: 're-card', 'aria-labelledby': 're-tree-heading' }, [
          h('h3', { id: 're-tree-heading' }, 'Expression structure'),
          h('p', { class: 're-muted' }, 'Select any node to highlight its subexpression.'),
          parsed.value.tree
            ? h('div', { class: 're-tree-scroll' }, [h('ul', { class: 're-tree' }, [renderExpressionTree(parsed.value.tree, selectNode)])])
            : h('p', { class: 're-muted' }, 'Enter a valid expression to see its structure.')
        ])
      ]),
      h('div', { class: 're-analysis-column' }, [
        h('section', { class: 're-card', 'aria-labelledby': 're-test-heading' }, [
          h('h3', { id: 're-test-heading' }, 'Test words'),
          h('p', { class: 're-muted' }, 'Tests the entire word. An empty field or Λ represents the null word.'),
          h('div', { class: 're-tests' }, tests.value.map((test, index) => {
            const result = resultFor(test.word);
            return h('div', { class: 're-test-row', key: test.id }, [
              h('input', {
                class: 're-input re-word', value: test.word, maxlength: 512,
                placeholder: 'Λ', spellcheck: false,
                'aria-label': 'Test word ' + (index + 1),
                onInput: (event: Event) => { test.word = (event.target as HTMLInputElement).value; }
              }),
              h('span', { class: ['re-result', 're-' + result.style], role: 'status' }, result.label),
              toolButton('×', 'Remove test word ' + (index + 1), () => {
                tests.value = tests.value.filter(item => item.id !== test.id);
              })
            ]);
          })),
          toolButton('Add word', 'Add a test word', () => tests.value.push({ id: nextTestId++, word: '' }), tests.value.length >= 32)
        ]),
        h('section', { class: 're-card', 'aria-labelledby': 're-language-heading' }, [
          h('h3', { id: 're-language-heading' }, 'Language preview'),
          h('label', { for: 're-max-length' }, 'Maximum word length: ' + maxLength.value),
          h('input', {
            id: 're-max-length', type: 'range', min: 0, max: 6, step: 1, value: maxLength.value,
            onInput: (event: Event) => { maxLength.value = Number((event.target as HTMLInputElement).value); }
          }),
          h('p', { class: 're-muted' }, 'Accepted words within the selected length, in length-first order. This is a finite preview, not a finiteness test.'),
          preview.value ? h('div', [
            h('p', { role: 'status' }, preview.value.words.length + ' displayed' + (preview.value.truncated ? ' (preview limit reached)' : '')),
            h('div', { class: 're-word-list' },
              preview.value.words.map(word => h('code', { key: word, class: 're-word-chip' }, word || EMPTY_WORD))),
            !preview.value.words.length ? h('p', { class: 're-muted' }, 'No accepted words within this preview.') : null
          ]) : h('p', { class: 're-muted' }, 'Enter a valid expression to preview its language.')
        ])
      ]),
      exampleOpen.value ? h(WorkspaceDialog, { action: 'example', headingId: 're-example-dialog', persistent: false, examples: examples.map(e => ({ name: e.label, description: e.source })), onExample: (i: number) => chooseExample(examples[i].source), onClose: () => { exampleOpen.value = false; } }) : null
    ]);
  }
});
