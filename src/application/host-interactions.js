import { cloneHostData } from '../features/network/host-state-data.js';
import { decodeCheckpointSourceData } from '../persistence/host-interactions.js';
import { getLocalActor } from './actor-directory.js';
import { itemDomainsFor, isWorldActor } from './actor-rules.js';
import { bindItemContext, getItemOwner } from '../features/items/ownership.js';
import { snapshotWorldFeeNpcs, restoreWorldFeeNpcs } from './world-actor-fee-npc.js';
import { snapshotWorldDialogues, restoreWorldDialogues } from './world-actor-dialogue.js';
import { snapshotWorldUpgrade, restoreWorldUpgrade } from './world-actor-upgrade.js';
import { snapshotWorldTeamFloors, restoreWorldTeamFloors } from './world-team-floor-transition.js';
import { snapshotWorldTrades, restoreWorldTrades } from './world-party-trade.js';
import { snapshotWorldFusion, prepareWorldFusionRestore, restoreWorldFusion } from './world-actor-fusion.js';
import { snapshotWorldTeamRecovery, restoreWorldTeamRecovery } from './world-team-recovery.js';
import {
  snapshotWorldSurvivalStone,
  prepareWorldSurvivalStoneRestore,
  restoreWorldSurvivalStone,
} from './world-survival-stone.js';
import {
  snapshotWorldActorPetInteractions,
  prepareWorldActorPetInteractionsRestore,
  restoreWorldActorPetInteractions,
} from './world-actor-pet-interactions.js';
import {
  snapshotWorldSpecialFloorObjectives,
  prepareWorldSpecialFloorObjectivesRestore,
  restoreWorldSpecialFloorObjectives,
} from './world-special-floor-objectives.js';
import {
  snapshotWorldBossExits,
  prepareWorldBossExitsRestore,
  restoreWorldBossExits,
} from './world-boss-exits.js';
import {
  snapshotWorldFinalEnding,
  worldEndingLockActorIds,
  prepareWorldFinalEndingRestore,
  restoreWorldFinalEnding,
} from './world-final-ending.js';

const staged = new WeakMap();
const limits = Object.freeze({ maxNodes: 4000000, maxDepth: 64, maxBytes: 64 * 1024 * 1024 });
const requireValue = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: interactions ' + message), {
      code: 'CHECKPOINT_INTERACTIONS_STATE',
    });
  return value;
};
const captureStage = (code, read) => {
  try {
    return read();
  } catch (error) {
    // Only a fixed stage code may cross worker IPC; private labels/configs stay
    // in the local exception. Never sweep or repair a failed snapshot here.
    if (typeof error.code !== 'string') error.code = code;
    throw error;
  }
};
const own = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  requireValue(descriptor && Object.hasOwn(descriptor, 'value'), 'source has an accessor or missing field');
  return descriptor.value;
};

/** Encode only pending NPC primary sources; retained occupants use ordinary item
 * records, since arbitrary item Maps can contain live native values/functions.
 */
function sourceTable(records, sources) {
  const ids = new Set(records.map((r) => r.npcId)),
    sourceById = new Map();
  for (const item of sources) {
    const id = String(own(item, '唯一标识'));
    requireValue(!sourceById.has(id) || sourceById.get(id) === item, 'conflicting native source identity');
    sourceById.set(id, item);
  }
  const data = { version: 1, npcs: [], maps: [], nodes: [] },
    maps = new Map(),
    nodes = new Map();
  const encode = (value) => {
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) return { value };
    requireValue(value && typeof value === 'object', 'non-data NPC configuration');
    if (nodes.has(value)) return { ref: nodes.get(value) };
    const array = Array.isArray(value),
      prototype = Object.getPrototypeOf(value),
      descriptors = Object.getOwnPropertyDescriptors(value),
      id = 'd' + nodes.size;
    requireValue(
      (array || prototype === Object.prototype || prototype === null) && nodes.size < 1000000,
      'unsupported or oversized source data graph',
    );
    nodes.set(value, id);
    const node = {
      id,
      type: array ? 'array' : 'object',
      nullPrototype: !array && prototype === null,
      frozen: Object.isFrozen(value),
      entries: [],
    };
    data.nodes.push(node);
    for (const key of Reflect.ownKeys(descriptors)) {
      if (array && key === 'length') continue;
      const descriptor = descriptors[key];
      requireValue(
        typeof key === 'string' &&
          Object.hasOwn(descriptor, 'value') &&
          descriptor.enumerable &&
          !['__proto__', 'prototype', 'constructor'].includes(key),
        'unsafe source data property',
      );
      node.entries.push([key, encode(descriptor.value)]);
    }
    return { ref: id };
  };
  for (const npcId of ids) {
    const npc = requireValue(sourceById.get(npcId), 'pending NPC has no native primary source'),
      map = own(npc, '自定义数据');
    requireValue(Object.getPrototypeOf(map) === Map.prototype, 'source Map is not native');
    if (!maps.has(map)) {
      const mapRef = 'm' + maps.size,
        entries = [...Map.prototype.entries.call(map)];
      // Already validated by the adapter; repeat the pure check before traversing
      // descriptors so cycles/accessors/native objects never enter the ref table.
      cloneHostData(entries, { maxNodes: 20000, maxDepth: 24, maxBytes: 1024 * 1024 });
      maps.set(map, mapRef);
      data.maps.push({ id: mapRef, entries: entries.map(([key, value]) => [encode(key), encode(value)]) });
    }
    data.npcs.push({ npcId, mapRef: maps.get(map) });
  }
  return data;
}

/** Snapshot before removing any busy gate. Every admitted lock has exactly one
 * proven owner; all unsupported/busy workflows remain the caller's save barrier.
 */
export function snapshotHostInteractions(runtime) {
  requireValue(!staged.has(runtime), 'restored authorities have not been installed');
  const fee = captureStage('CHECKPOINT_FEE_NPC_STATE', () => snapshotWorldFeeNpcs(runtime)),
    dialogue = captureStage('CHECKPOINT_DIALOGUE_STATE', () => snapshotWorldDialogues(runtime)),
    upgrade = snapshotWorldUpgrade(runtime),
    teamFloor = snapshotWorldTeamFloors(runtime),
    trade = snapshotWorldTrades(runtime),
    recovery = captureStage('CHECKPOINT_TEAM_RECOVERY_STATE', () => snapshotWorldTeamRecovery(runtime)),
    specialFloors = captureStage('CHECKPOINT_SPECIAL_FLOOR_STATE', () => ({
      version: 2,
      floors: snapshotWorldSpecialFloorObjectives(runtime).floors,
      bossExits: snapshotWorldBossExits(runtime),
    })),
    ending = captureStage('CHECKPOINT_ENDING_STATE', () => snapshotWorldFinalEnding(runtime)),
    petManagement = captureStage('CHECKPOINT_PET_MANAGEMENT_STATE', () =>
      snapshotWorldActorPetInteractions(runtime),
    ),
    fusion = captureStage('CHECKPOINT_FUSION_STATE', () => snapshotWorldFusion(runtime)),
    survival = captureStage('CHECKPOINT_SURVIVAL_STATE', () => snapshotWorldSurvivalStone(runtime)),
    sources = [
      ...new Set([...fee.sources, ...dialogue.sources, ...survival.sources, ...survival.backupItems]),
    ],
    records = [...fee.data.records, ...dialogue.data.records],
    locks = new Map();
  const claim = (id, kind) => {
    requireValue(!locks.has(id), 'more than one active owner claims a movement lock');
    locks.set(id, kind);
  };
  for (const record of fee.data.records) claim(record.actorId, 'feeNpc');
  for (const record of dialogue.data.records) claim(record.actorId, 'dialogue');
  for (const record of upgrade.phase?.records ?? [])
    if (record.boundToCurrentBody && record.locked) claim(record.actorId, 'upgrade');
  for (const offer of trade.offers) for (const side of offer.sides) claim(side.actorId, 'trade');
  for (const id of worldEndingLockActorIds(runtime)) claim(id, 'ending');
  for (const record of petManagement.records) claim(record.actorId, 'petManagement');
  for (const id of survival.locks.keys()) claim(id, 'survival');
  const carried = new Map(),
    ownedGround = new Map();
  for (const record of dialogue.data.records) {
    const npc = requireValue(
      sources.find((item) => String(own(item, '唯一标识')) === record.npcId),
      'dialogue NPC source is missing',
    );
    if (record.source.kind !== 'tombstone' && record.source.ownerId !== null) {
      requireValue(getItemOwner(npc)?.id === record.actorId, 'ground NPC execution owner changed');
      ownedGround.set(npc, record);
    }
    if (record.source.kind === 'carried') {
      requireValue(!carried.has(npc), 'carried NPC belongs to more than one cursor');
      carried.set(npc, record);
    }
  }
  const data = cloneHostData(
    {
      version: 8,
      feeNpc: fee.data,
      dialogue: dialogue.data,
      upgrade,
      teamFloor,
      trade,
      recovery,
      specialFloors,
      ending,
      petManagement,
      fusion: fusion.data,
      survival: survival.data,
      sourceData: sourceTable(records, sources),
    },
    limits,
  );
  return {
    data,
    sources,
    locks,
    carried,
    ownedGround,
    fusionRoots: fusion.roots,
    survivalRoots: { backupItems: survival.backupItems, backupMonsters: survival.backupMonsters },
  };
}

/** Restore ordered data and original flag values while entities are still detached,
 * before private ownership, status providers or any dialogue lease can be bound.
 */
export function prepareHostInteractionSources(runtime, saved, items) {
  if (![3, 4, 5, 6, 7, 8].includes(saved.version)) return;
  const maps = decodeCheckpointSourceData(saved.interactions.sourceData),
    records = [...saved.interactions.feeNpc.records, ...saved.interactions.dialogue.records],
    done = new Set();
  for (const record of records) {
    if (done.has(record.npcId)) continue;
    const npc = requireValue(items.get(record.npcId), 'unresolved prepared NPC'),
      Type =
        runtime.types[
          record.sourceConfiguration ? '自定义NPC' : record.kind === 'gambler' ? '赌徒' : '佣兵契约'
        ];
    requireValue(
      typeof Type === 'function' && Object.getPrototypeOf(npc) === Type.prototype,
      'prepared NPC type changed',
    );
    const map = requireValue(maps.get(record.npcId), 'prepared NPC Map is missing'),
      descriptor = Object.getOwnPropertyDescriptor(npc, '自定义数据');
    requireValue(
      descriptor && Object.hasOwn(descriptor, 'value') && descriptor.writable,
      'prepared NPC Map is not writable native data',
    );
    npc.自定义数据 = map;
    for (const flag of record.flags) {
      const field = Object.getOwnPropertyDescriptor(npc, flag.key);
      requireValue(
        !field || (Object.hasOwn(field, 'value') && field.writable),
        'prepared NPC flag is not native data',
      );
      // `defined` describes the value, not whether a descriptor existed. Generic
      // NPCs require these own fields even when their original value was undefined.
      Object.defineProperty(npc, flag.key, {
        ...(field ?? { enumerable: true, configurable: true, writable: true }),
        value: flag.defined ? flag.value : undefined,
      });
    }
    requireValue(
      JSON.stringify([...Map.prototype.entries.call(map)]) === record.dataKey,
      'prepared source fingerprint changed',
    );
    done.add(record.npcId);
  }
}

/** Inventory membership is not execution ownership: ordinary collected NPCs are
 * deliberately unbound. Only an explicitly captured owner is restored, after the
 * real actor's rule bundle exists; no old custom closure/domain crosses the disk.
 */
export function restoreHostInteractionOwners(runtime, saved, { actors, items }) {
  if (![3, 4, 5, 6, 7, 8].includes(saved.version)) return;
  for (const record of saved.interactions.dialogue.records) {
    const npc = requireValue(items.get(record.npcId), 'NPC owner source is missing'),
      expected = record.source.ownerId === null ? undefined : actors.get(record.source.ownerId),
      owner = getItemOwner(npc);
    requireValue(
      record.source.ownerId === null || isWorldActor(runtime, expected),
      'NPC owner body is missing',
    );
    if (expected === undefined) requireValue(owner === undefined, 'unowned NPC gained an execution owner');
    else {
      requireValue(owner === undefined || owner === expected, 'NPC belongs to another native owner');
      if (owner === undefined) bindItemContext(npc, expected, itemDomainsFor(runtime, expected));
    }
  }
}

/** Stage only after real bodies/items/statuses are hydrated. Registration will
 * install this graph synchronously before the first Host capture/handshake/task.
 */
export function stageHostInteractions(runtime, saved, { actors, items }) {
  if (![3, 4, 5, 6, 7, 8].includes(saved.version)) return;
  requireValue(
    !staged.has(runtime) && actors instanceof Map && items instanceof Map,
    'restore staging is not fresh',
  );
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    directory = runtime.players;
  staged.set(runtime, { data: saved.interactions, actors, items, state, world, dungeon, directory });
  runtime.onDispose(() => staged.delete(runtime));
}

export function installStagedHostInteractions(runtime, host) {
  const plan = staged.get(runtime);
  if (!plan) return false;
  requireValue(
    !runtime.disposed &&
      runtime.nativeHost === host &&
      !host.closed &&
      runtime.state === plan.state &&
      runtime.state.world === plan.world &&
      plan.world.地牢 === plan.dungeon &&
      runtime.players === plan.directory &&
      [...plan.actors].every(
        ([id, actor]) => runtime.players.has(id) && runtime.players.require(id) === actor,
      ) &&
      plan.actors.get(getLocalActor(runtime).id) === getLocalActor(runtime),
    'staged native graph changed',
  );
  const options = { items: plan.items, actors: plan.actors };
  const survival =
    plan.data.version === 8
      ? prepareWorldSurvivalStoneRestore(runtime, host, plan.data.survival, options)
      : null;
  requireValue(plan.data.version !== 8 || survival, 'survival restore token is missing');
  const fusion = [7, 8].includes(plan.data.version)
    ? prepareWorldFusionRestore(runtime, host, plan.data.fusion, options)
    : null;
  requireValue(![7, 8].includes(plan.data.version) || fusion, 'fusion restore token is missing');
  const petManagement = [6, 7, 8].includes(plan.data.version)
    ? prepareWorldActorPetInteractionsRestore(runtime, host, plan.data.petManagement, options)
    : null;
  requireValue(
    ![6, 7, 8].includes(plan.data.version) || petManagement,
    'pet management restore token is missing',
  );
  // Validate the existing ending sources/bodies before any domain is installed. The token is inert.
  const ending = [5, 6, 7, 8].includes(plan.data.version)
    ? prepareWorldFinalEndingRestore(runtime, host, plan.data.ending, plan.actors)
    : null;
  const specialFloors = [4, 5, 6, 7, 8].includes(plan.data.version)
    ? prepareWorldSpecialFloorObjectivesRestore(runtime, host, {
        version: plan.data.specialFloors.version,
        floors: plan.data.specialFloors.floors,
      })
    : null;
  const bossExits =
    [4, 5, 6, 7, 8].includes(plan.data.version) && plan.data.specialFloors.version === 2
      ? prepareWorldBossExitsRestore(runtime, host, plan.data.specialFloors.bossExits)
      : null;
  if (fusion) restoreWorldFusion(runtime, host, fusion);
  restoreWorldFeeNpcs(runtime, host, plan.data.feeNpc, options);
  restoreWorldDialogues(runtime, host, plan.data.dialogue, options);
  restoreWorldUpgrade(runtime, host, plan.data.upgrade, options);
  restoreWorldTeamFloors(runtime, host, plan.data.teamFloor, options);
  restoreWorldTrades(runtime, host, plan.data.trade);
  if ([2, 3, 4, 5, 6, 7, 8].includes(plan.data.version))
    restoreWorldTeamRecovery(runtime, host, plan.data.recovery);
  if (specialFloors) restoreWorldSpecialFloorObjectives(runtime, host, specialFloors);
  if (bossExits) restoreWorldBossExits(runtime, host, bossExits);
  if (ending) restoreWorldFinalEnding(runtime, host, ending);
  if ([6, 7, 8].includes(plan.data.version)) restoreWorldActorPetInteractions(runtime, host, petManagement);
  if (survival) restoreWorldSurvivalStone(runtime, host, survival);
  // Failure keeps the staging marker. The candidate must be disposed, not reused
  // or repaired by finish()/retire(), which would unlock and emit side effects.
  staged.delete(runtime);
  return true;
}
