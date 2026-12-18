import { showConfirmationDialog } from '../ui/confirmation-dialog.js';

const portsByRuntime = new WeakMap();
const active = new WeakMap();

function createPorts(runtime) {
  return {
    get document() {
      return runtime.platform.document;
    },
    get commandLineMode() {
      return runtime.state.game.命令行模式开启;
    },
    get setTimeout() {
      return runtime.platform.setTimeout;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    portsByRuntime.set(runtime, createPorts(runtime));
    runtime.onDispose?.(() => active.get(runtime)?.remove());
  }
  return portsByRuntime.get(runtime);
}

export function showConfirmationDialogWithRuntime(runtime, message, onConfirm, options) {
  const ports = getPorts(runtime);
  if (!options) return showConfirmationDialog(ports, message, onConfirm);
  const view = showConfirmationDialog(ports, message, onConfirm, options);
  if (!view) return;
  active.set(runtime, view);
  const off = ['session:connecting', 'session:disconnected', 'protocol:reset', 'protocol:snapshot'].map(
    (name) => runtime.events?.on?.(name, () => view.remove()),
  );
  const remove = view.remove;
  view.remove = () => {
    if (active.get(runtime) === view) active.delete(runtime);
    for (const stop of off.splice(0)) stop?.();
    remove();
  };
  return view;
}
