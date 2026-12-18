import { getAvailableDefinitions } from '../features/content/catalog.js';

/** Bind catalog discovery to the current runtime's live item pools and types. */
export function getAvailableDefinitionsWithRuntime(runtime) {
  return getAvailableDefinitions({
    get data() {
      return runtime.data;
    },
    get types() {
      return runtime.types;
    },
  });
}
