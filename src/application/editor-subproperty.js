import { getLocalEditorContext } from './editor-context.js';
import { openSubpropertyEditor } from '../ui/editor/subproperty-panel.js';

const localPorts = new WeakMap();

export function getLocalEditorSubpropertyPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        effects: {
          value: {
            getNotify: () => runtime.rules.notifications.显示通知,
            getClone: () => runtime.rules.cloning.克隆场景物品,
          },
        },
      }),
    );
  return localPorts.get(runtime);
}

export function openLocalSubpropertyEditor(runtime, parent, key, options) {
  return openSubpropertyEditor(getLocalEditorSubpropertyPorts(runtime), parent, key, options);
}
