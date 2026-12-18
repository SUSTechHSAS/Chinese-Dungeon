import { cloneCell, cloneEditorItem, cloneEditorMonster } from '../features/world/cell-cloning.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const legacyReceiver = runtime.compat?.thisValue?.(undefined) ?? runtime.platform?.window;
  return {
    legacyReceiver,
    types: {
      get cell() {
        return runtime.types.单元格;
      },
      get giantMonster() {
        return runtime.types.巨人怪物;
      },
      get giantPart() {
        return runtime.types.巨人部位;
      },
      get centipedeMonster() {
        return runtime.types.蜈蚣怪物;
      },
      get centipedePart() {
        return runtime.types.蜈蚣部位;
      },
    },
    cellTypes: {
      get monster() {
        return runtime.data.单元格类型.怪物;
      },
    },
    cloning: {
      getItem() {
        return runtime.rules.cloning.克隆场景物品;
      },
      getMonster() {
        return runtime.rules.cloning.克隆场景怪物;
      },
      getDeepClone() {
        return runtime.rules.cloning.deepClone;
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, legacyReceiver, []);
    },
    now() {
      const DateConstructor = runtime.platform?.window?.Date ?? Date;
      return DateConstructor.now();
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function cloneEditorItemWithRuntime(runtime, originalItem) {
  return cloneEditorItem(originalItem, getPorts(runtime));
}

export function cloneEditorMonsterWithRuntime(runtime, originalMonster) {
  return cloneEditorMonster(originalMonster, getPorts(runtime));
}

export function cloneCellWithRuntime(runtime, originalCell) {
  return cloneCell(originalCell, getPorts(runtime));
}
