import {
  restoreItemPresentation,
  restoreInvisibleGasTrapPresentation,
} from '../ui/items/restored-item-presentation.js';

const localPorts = new WeakMap();

/** Item construction is local compatibility wiring, not ownership or remote authority. */
export function getLocalItemRestorationPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      get types() {
        return runtime.types;
      },
      get constructors() {
        return runtime.registry.constructors;
      },
      get console() {
        return runtime.platform.console;
      },
      now() {
        const DateConstructor = runtime.platform?.window?.Date ?? Date;
        return DateConstructor.now();
      },
      effects: {
        restorePresentation: (item) =>
          restoreItemPresentation(item, {
            get types() {
              return runtime.types;
            },
            get icons() {
              return runtime.state.render.图标映射;
            },
          }),
        restoreTrapPresentation: (item) =>
          restoreInvisibleGasTrapPresentation(item, {
            get types() {
              return runtime.types;
            },
            get icons() {
              return runtime.state.render.图标映射;
            },
          }),
      },
    });
  }
  return localPorts.get(runtime);
}
