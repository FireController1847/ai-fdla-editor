import { onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue';

export interface DialogLifecycleOptions {
  autoOpen?: boolean;
  modal?: boolean | (() => boolean);
  onDeactivate?: () => void;
}

export function useDialog(options: DialogLifecycleOptions = {}) {
  const dialog = ref<HTMLDialogElement | null>(null);

  function close() {
    if (dialog.value?.open) dialog.value.close();
  }

  function open() {
    const element = dialog.value;
    if (!element || element.open) return;
    const modal = typeof options.modal === 'function' ? options.modal() : options.modal ?? true;
    if (modal) element.showModal();
    else element.show();
  }

  onMounted(() => { if (options.autoOpen !== false) open(); });

  onBeforeUnmount(close);
  onDeactivated(() => {
    close();
    options.onDeactivate?.();
  });

  return { dialog, open, close };
}
