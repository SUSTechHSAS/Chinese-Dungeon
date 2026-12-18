import { copyTextToClipboard, createClipboardDocumentPorts } from '../ui/effects/clipboard.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  return createClipboardDocumentPorts(() => runtime.platform.document);
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function copyTextToClipboardWithRuntime(runtime, value) {
  return copyTextToClipboard(value, getPorts(runtime));
}
