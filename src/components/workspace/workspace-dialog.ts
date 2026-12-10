import { defineComponent, h, ref, onBeforeUnmount, type PropType } from 'vue';
import { PopupDialog } from '../popup-dialog.ts';
import { readDocument } from './document.ts';
import './workspace-dialog.css';

export interface ExampleOption { name: string; description?: string }
export const WorkspaceDialog = defineComponent({
  name: 'WorkspaceDialog',
  props: {
    action: { type: String as PropType<'new' | 'example' | 'load'>, required: true },
    examples: { type: Array as PropType<readonly ExampleOption[]>, default: () => [] },
    decode: { type: Function as PropType<(value: unknown) => object> },
    onNew: { type: Function as PropType<() => void> },
    onExample: { type: Function as PropType<(index: number) => void> },
    onLoad: { type: Function as PropType<(value: object) => void> },
    headingId: { type: String, required: true },
    persistent: { type: Boolean, default: true }
  },
  emits: { close: () => true },
  setup(props, { emit }) {
    const index = ref(0), error = ref(''), filename = ref(''), reading = ref(false), valid = ref(false);
    let pending: object | null = null, request = 0;
    onBeforeUnmount(() => { request++; });
    async function chooseFile(event: Event) {
      const file = (event.target as HTMLInputElement).files?.[0], token = ++request;
      pending = null; valid.value = false; error.value = ''; filename.value = file?.name ?? ''; reading.value = !!file;
      if (!file || !props.decode) { reading.value = false; return; }
      try {
        const value = await readDocument(file, props.decode);
        if (token === request) { pending = value; valid.value = true; }
      } catch (reason) { if (token === request) error.value = reason instanceof Error ? reason.message : String(reason); }
      finally { if (token === request) reading.value = false; }
    }
    function apply() {
      try {
        if (props.action === 'example') props.onExample?.(index.value);
        else if (props.action === 'new') props.onNew?.();
        else if (pending && valid.value) props.onLoad?.(pending);
        else return;
        emit('close');
      } catch (reason) { error.value = reason instanceof Error ? reason.message : String(reason); }
    }
    return () => h(PopupDialog, {
      title: props.action === 'example' ? 'Choose example' : props.action === 'load' ? 'Load workspace' : 'Create new workspace?',
      headingId: props.headingId, width: 460, onClose: () => emit('close')
    }, { default: () => h('div', { class: 'workspace-dialog-body' }, [
      h('p', props.persistent ? 'This replaces your current draft. Save a JSON copy first to keep your work.' : 'This replaces your current expression.'),
      props.action === 'example' ? h('div', { class: 'workspace-example-list', role: 'group', 'aria-label': 'Examples' }, props.examples.map((item, i) =>
        h('button', { type: 'button', key: i, class: ['workspace-example', index.value === i && 'workspace-example-selected'], 'aria-pressed': index.value === i, onClick: () => { index.value = i; } }, [
          h('strong', item.name), item.description ? h('span', item.description) : null
        ]))) : null,
      props.action === 'load' ? h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Workspace JSON file', onChange: (event: Event) => { void chooseFile(event); } }) : null,
      reading.value ? h('p', { role: 'status' }, 'Reading file…') : valid.value ? h('p', { role: 'status' }, filename.value + ' · ready to load') : null,
      error.value ? h('p', { class: 'workspace-dialog-error', role: 'alert' }, error.value) : null,
      h('div', { class: 'workspace-dialog-actions' }, [
        h('button', { type: 'button', class: 'workspace-dialog-button', onClick: () => emit('close') }, 'Cancel'),
        h('button', { type: 'button', class: 'workspace-dialog-button', disabled: props.action === 'load' ? !valid.value || reading.value : props.action === 'example' && !props.examples.length, onClick: apply }, props.action === 'new' ? 'Create new' : 'Load and replace')
      ])
    ]) });
  }
});
