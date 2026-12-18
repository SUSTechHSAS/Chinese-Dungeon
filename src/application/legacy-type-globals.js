import { publishLegacyTypeGlobals } from '../features/compatibility/legacy-type-globals.js';

export function publishLegacyTypeGlobalsWithRuntime(runtime) {
  publishLegacyTypeGlobals({
    getTarget() {
      return runtime.platform.window;
    },
    getType(name) {
      return runtime.types[name];
    },
  });
}
