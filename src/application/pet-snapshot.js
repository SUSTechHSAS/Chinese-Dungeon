import {
  applyActivePetSnapshot,
  findActivePetForRecord,
  preparePetReferences,
} from '../features/pets/snapshot.js';
import { getLocalActor } from './actor-directory.js';

function petScope(runtime) {
  return {
    types: runtime.types,
    animations: runtime.state.world.怪物动画状态,
    effects: { getRestoreItem: () => runtime.rules.persistence.恢复物品 },
  };
}

/** The existing protocol has no pet owner IDs; this remains its local view, not remote-actor routing. */
export function applyLocalActivePetSnapshot(runtime, records) {
  return applyActivePetSnapshot(getLocalActor(runtime), records, petScope(runtime));
}

export function restoreLocalPlayerSnapshotItem(runtime, actor, record, symbols) {
  return (
    findActivePetForRecord(actor, record, runtime.types, runtime.registry.constructors) ??
    runtime.rules.persistence.恢复物品.call(void 0, record, symbols)
  );
}

export function prepareLocalPetReferences(runtime, actor, replacements, projected) {
  return preparePetReferences(actor, replacements, petScope(runtime), projected);
}
