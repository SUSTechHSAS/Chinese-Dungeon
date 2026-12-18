import { bindItemContext, getItemOwner } from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { activateMovementEquipment } from '../features/player/actor-movement-effects.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { createWorldActorTorchPorts } from './world-actor-torch.js';
import { createWorldActorTreasureRingPorts } from './world-actor-treasure-ring.js';
import { beginWorldActorWarpGate, getWorldActorWarpGateInteraction } from './world-actor-warp-gate.js';
import { isExplorationInventoryBusy } from './world-actor-exploration-inventory.js';
import {
  createWorldExplorationLifetime,
  captureWorldExplorationHandoff,
  prepareWorldExplorationMethod,
  getWorldExplorationRecord,
  retireWorldExploration,
  wrapWorldExplorationMethod,
  removeExplorationTimer,
  sweepStaleExplorationItems,
  hasBoundWorldTorch,
  consumeWorldExplorationRebuildTicket,
  isFailedWorldExplorationRebuild,
  isWorldExplorationRebuildBusy,
} from './world-actor-exploration-lifetime.js';

export const supportedWorldActorExploration = Object.freeze(['火把', '寻宝戒指']);
const explorationCallbacks = Object.freeze({
  火把: Object.freeze([
    ['使用', 0],
    ['装备', 0],
    ['取消装备', 0],
    ['更新倒计时', 0],
    ['触发爆炸', 0],
    ['当被丢弃', 2],
    ['当被收集', 1],
    ['安全销毁', null],
  ]),
  寻宝戒指: Object.freeze([
    ['使用', null],
    ['装备', null],
    ['取消装备', null],
    ['尝试生成折跃门', null],
    ['安全销毁', null],
  ]),
});
export function worldExplorationKind(runtime, item) {
  return (
    item &&
    supportedWorldActorExploration.find(
      (name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
    )
  );
}

export function adoptWorldExplorationItem(runtime, actor, item, domains, ticket = undefined) {
  if (
    isFailedWorldExplorationRebuild(runtime, item) ||
    (ticket === undefined && isWorldExplorationRebuildBusy(runtime, actor))
  )
    return false;
  const renewal =
    ticket === undefined ? null : consumeWorldExplorationRebuildTicket(runtime, actor, item, domains, ticket);
  let record;
  try {
    const kind = worldExplorationKind(runtime, item);
    if (!kind) {
      if (renewal) throw new TypeError('Native torch rebuild source changed');
      return false;
    }
    if (!isWorldActor(runtime, actor) || actor.inventory.get(item.唯一标识) !== item)
      throw new TypeError('Exploration item requires its registered inventory owner');
    const previous = getWorldExplorationRecord(runtime, item);
    if (!renewal && previous?.actor === actor && previous.carried()) return true;
    if (previous?.frames.length) throw new TypeError('Exploration item is busy');
    const owner = getItemOwner(item);
    if (owner && owner !== actor) throw new TypeError('Exploration item belongs to another actor');
    if (renewal) {
      if (previous !== renewal.previous || owner) throw new TypeError('Native torch rebuild binding changed');
    } else if (previous) retireWorldExploration(previous, true);
    else if (owner) throw new TypeError('Exploration item has an unregistered binding');
    record = createWorldExplorationLifetime(runtime, actor, item, domains, kind);
    record.renew = () => adoptWorldExplorationItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    record.ports =
      kind === '火把' ? createWorldActorTorchPorts(record) : createWorldActorTreasureRingPorts(record);
    bindItemContext(item, actor, { inventory: domains.inventory, exploration: record.ports });
    const callbacks = explorationCallbacks[kind];
    for (const [name, index] of callbacks) wrapWorldExplorationMethod(record, name, item[name], index);
    if (renewal) renewal.commit(record);
    else if (
      kind === '火把' &&
      item.已装备 &&
      actor.attributes.当前生命值 > 0 &&
      !runtime.state.world.所有计时器.includes(item)
    )
      runtime.state.world.所有计时器.push(item);
    return true;
  } catch (error) {
    renewal?.abort(record);
    throw error;
  }
}

/** Prepare the recipient's native ports and wrappers only after the entire trade was admitted. */
export function captureWorldActorExplorationHandoff(runtime, from, item) {
  const kind = worldExplorationKind(runtime, item);
  if (!kind || isFailedWorldExplorationRebuild(runtime, item) || isWorldExplorationRebuildBusy(runtime, from))
    return null;
  const source = captureWorldExplorationHandoff(runtime, from, item, kind, explorationCallbacks[kind]);
  if (!source) return null;
  return Object.freeze({
    current: source.current,
    methods: source.methods,
    sourceDomains: source.sourceDomains,
    canReceive: source.canReceive,
    prepare(to, domains) {
      const lease = source.prepare(to, domains);
      if (!lease) return null;
      const record = lease.record;
      record.renew = () => adoptWorldExplorationItem(runtime, to, item, itemDomainsFor(runtime, to));
      record.ports =
        kind === '火把' ? createWorldActorTorchPorts(record) : createWorldActorTreasureRingPorts(record);
      for (const [name, index] of explorationCallbacks[kind]) {
        const original = lease.originals.find((entry) => entry.name === name);
        prepareWorldExplorationMethod(record, name, original.method, index, original.descriptor);
      }
      return Object.freeze({
        domains: Object.freeze({ inventory: domains.inventory, exploration: record.ports }),
        current: lease.current,
        commit: lease.commit,
      });
    },
  });
}

export function detachWorldExplorationItem(runtime, actor, item, ground = false) {
  if (isFailedWorldExplorationRebuild(runtime, item)) return false;
  const record = getWorldExplorationRecord(runtime, item);
  if (!record || record.actor !== actor || record.frames.length) return false;
  retireWorldExploration(record, true);
  if (
    ground &&
    record.kind === '火把' &&
    item.自定义数据.get('耐久') > 0 &&
    runtime.state.world.地牢[item.y]?.[item.x]?.关联物品 === item &&
    !runtime.state.world.所有计时器.includes(item)
  )
    runtime.state.world.所有计时器.push(item);
  return true;
}

export function sweepWorldExplorationItems(runtime, actor) {
  getWorldActorWarpGateInteraction(runtime, actor);
  sweepStaleExplorationItems(runtime, actor);
  for (const item of actor.inventory.values()) {
    if (!worldExplorationKind(runtime, item)) continue;
    if (isFailedWorldExplorationRebuild(runtime, item) || isWorldExplorationRebuildBusy(runtime, actor))
      continue;
    adoptWorldExplorationItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    const record = getWorldExplorationRecord(runtime, item);
    if (record.kind !== '火把') continue;
    if (!(actor.attributes.当前生命值 > 0) || !item.已装备) removeExplorationTimer(record);
    else if (!runtime.state.world.所有计时器.includes(item)) runtime.state.world.所有计时器.push(item);
  }
}

export function advanceWorldTorch(runtime, local, item) {
  const record = getWorldExplorationRecord(runtime, item);
  if (!record) return item.更新倒计时(local);
  if (record.carried() && record.actor.attributes.当前生命值 > 0) return item.更新倒计时(record.actor);
}

export function activateWorldExplorationMovement(runtime, actor) {
  sweepWorldExplorationItems(runtime, actor);
  const portal = runtime.state.world.地牢[actor.position.y]?.[actor.position.x]?.关联物品;
  if (portal && Object.getPrototypeOf(portal) === runtime.types.折跃门?.prototype)
    beginWorldActorWarpGate(runtime, actor, portal);
  if (
    !runtime.types.寻宝戒指 ||
    !getActiveEquipment(actor).some((item) => worldExplorationKind(runtime, item) === '寻宝戒指')
  )
    return;
  return activateMovementEquipment(
    actor,
    { floor: runtime.state.world.当前层数 },
    { treasureRing: runtime.types.寻宝戒指 },
    { getActivateTreasure: (_selected, item) => item.尝试生成折跃门 },
  );
}

export function worldExplorationBusy(runtime, item) {
  return isExplorationInventoryBusy(item) || Boolean(getWorldExplorationRecord(runtime, item)?.frames.length);
}

export function worldTorchLight(runtime, actor) {
  let range = 0;
  if (!(actor.attributes.当前生命值 > 0) || !hasBoundWorldTorch(runtime, actor)) return range;
  for (const item of getActiveEquipment(actor)) {
    const record = getWorldExplorationRecord(runtime, item);
    if (
      record?.kind !== '火把' ||
      !record.carried() ||
      !(record.data.get('耐久') > 0) ||
      record.data.get('静默回合') > 0
    )
      continue;
    const value = record.data.get('光照范围');
    if (Number.isFinite(value) && value > range) range = value;
  }
  return range;
}
