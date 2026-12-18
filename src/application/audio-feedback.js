import { getLocalActor } from './actor-directory.js';
import { isWorldActor, playerBodies } from './actor-rules.js';
import { getItemOwner } from '../features/items/ownership.js';
import { getWorldFloorEpoch, onWorldFloorEpochChange } from './world-floor-lifetime.js';
import {
  AUDIO_FEEDBACK_CAPABILITY,
  isAudioFeedback,
  recordAudioReceipt,
  captureAudioReceipts,
  forgetAudioReceipts,
  sameAudioScope,
} from '../features/network/audio-receipts.js';

const controllers = new WeakMap();
const counter = (value) => Number.isSafeInteger(value) && value >= 0;

function realActor(runtime, actor) {
  return !runtime.disposed && !runtime.state.network?.联机模式 && isWorldActor(runtime, actor);
}

function audioScope(runtime, actor) {
  const world = runtime.state.world;
  return {
    world,
    dungeon: world.地牢,
    size: world.地牢大小,
    floor: world.当前层数,
    mode: world.地牢生成方式,
    epoch: getWorldFloorEpoch(runtime),
    owner: actor.id,
    attributes: actor.attributes,
  };
}

function captureRecipient(runtime, actor) {
  return realActor(runtime, actor) ? { actor, scope: audioScope(runtime, actor) } : null;
}

/** Capture real ownership before any damage callback can move/remove a caster or switch floors. */
export function captureMonsterAudioRecipients(runtime, source, credit = null) {
  if (runtime.players?.localIsObserver !== true || runtime.disposed || runtime.state.network?.联机模式)
    return [];
  const bodies = playerBodies(runtime).filter((actor) => realActor(runtime, actor));
  let owner = credit ?? getItemOwner(source);
  if (!owner && source && typeof source === 'object') {
    owner = bodies.find(
      (actor) =>
        source === actor ||
        source === actor.position ||
        actor.activePets.includes(source) ||
        actor.summons.includes(source),
    );
    // A coordinate source is an original body attack, not a natural monster sharing its tile.
    if (!owner && !(typeof runtime.types.怪物 === 'function' && source instanceof runtime.types.怪物))
      owner = bodies.find((actor) => actor.position.x === source.x && actor.position.y === source.y);
  }
  const selected = owner ? [owner] : bodies;
  return selected.map((actor) => captureRecipient(runtime, actor)).filter(Boolean);
}

/** Recording is separate from playback so a common world sound still calls the old manager once. */
export function recordCapturedActorAudioWithRuntime(runtime, recipients, name) {
  installAudioFeedback(runtime);
  for (const { actor, scope } of recipients) {
    if (realActor(runtime, actor) && sameAudioScope(scope, audioScope(runtime, actor)))
      recordAudioReceipt(runtime, actor, scope, name);
  }
}

/** A native per-body callback retains one original manager call as well as its private receipt. */
export function recordActorAudioWithRuntime(runtime, actor, name) {
  const recipient = captureRecipient(runtime, actor);
  if (recipient) recordCapturedActorAudioWithRuntime(runtime, [recipient], name);
  const audio = runtime.data.音效管理器;
  return audio?.播放音效?.(name);
}

export function captureActorAudioFeedback(runtime, actor) {
  if (!realActor(runtime, actor)) return null;
  installAudioFeedback(runtime);
  return captureAudioReceipts(runtime, actor, audioScope(runtime, actor));
}

export function resetAudioFeedback(runtime) {
  const controller = controllers.get(runtime);
  if (!controller) return;
  controller.generation++;
  controller.cursor = null;
  controller.baselineRequired = true;
}

export function installAudioFeedback(runtime) {
  if (controllers.has(runtime)) return;
  const controller = { generation: 0, cursor: null, baselineRequired: true, disposed: false };
  controllers.set(runtime, controller);
  const off = [];
  for (const event of ['protocol:reset', 'session:connecting', 'session:disconnected']) {
    const stop = runtime.events?.on?.(event, () => resetAudioFeedback(runtime));
    if (typeof stop === 'function') off.push(stop);
  }
  off.push(runtime.events?.on?.('protocol:gap', (data) => {
    if (data?.full !== false) resetAudioFeedback(runtime);
  }));
  // A snapshot already baselined the journal at graph commit. Retire pending playback, not that cursor.
  const retire = () => controller.generation++;
  for (const event of ['protocol:snapshot', 'protocol:rejected']) {
    const stop = runtime.events?.on?.(event, retire);
    if (typeof stop === 'function') off.push(stop);
  }
  const cancelled = runtime.events?.on?.('protocol:cancelled', ({ reason } = {}) =>
    reason === 'snapshot' ? retire() : resetAudioFeedback(runtime),
  );
  if (typeof cancelled === 'function') off.push(cancelled);
  off.push(onWorldFloorEpochChange(runtime, () => resetAudioFeedback(runtime)));
  runtime.onDispose?.(() => {
    controller.disposed = true;
    resetAudioFeedback(runtime);
    forgetAudioReceipts(runtime);
    for (const stop of off) stop();
  });
}

function networkEnabled(runtime) {
  return (
    !runtime.disposed &&
    runtime.state.network?.联机模式 === true &&
    runtime.session?.protocol?.enabled === true &&
    runtime.session.transport?.connected !== false &&
    runtime.session.hasCapability?.(AUDIO_FEEDBACK_CAPABILITY) === true
  );
}

/** No guessed sound from HP/item diffs or ACKs: only this authenticated private journal. */
export function prepareNetworkAudioFeedback(runtime, { full, self, world, rev }) {
  installAudioFeedback(runtime);
  const controller = controllers.get(runtime);
  const receipt = self?.audio;
  if (
    !networkEnabled(runtime) ||
    !counter(rev) ||
    !isAudioFeedback(receipt) ||
    receipt.floor !== world.当前层数 ||
    (!full && receipt.owner !== runtime.state.network.本地玩家ID)
  )
    return null;
  const before = controller.cursor;
  const same = before && ['owner', 'floor', 'generation'].every((key) => before[key] === receipt[key]);
  const reset = full || controller.baselineRequired || !same;
  const sequence = !reset && receipt.sequence < before.sequence ? before.sequence : receipt.sequence;
  return {
    controller,
    generation: controller.generation,
    before,
    reset,
    committed: false,
    played: false,
    actor: getLocalActor(runtime),
    state: runtime.state,
    session: runtime.session,
    protocol: runtime.session.protocol,
    cursor: Object.freeze({
      owner: receipt.owner,
      floor: receipt.floor,
      generation: receipt.generation,
      sequence,
    }),
    events: reset
      ? []
      : receipt.events.filter((event) => event.sequence > before.sequence).map((event) => ({ ...event })),
  };
}

/** Commit the cursor before fallible DOM/presentation; retrying it cannot replay an old callback. */
export function commitNetworkAudioFeedback(runtime, prepared) {
  if (!prepared || prepared.committed || controllers.get(runtime) !== prepared.controller) return;
  const controller = prepared.controller;
  if (
    controller.disposed ||
    controller.generation !== prepared.generation ||
    controller.cursor !== prepared.before ||
    runtime.state !== prepared.state ||
    getLocalActor(runtime) !== prepared.actor ||
    runtime.session !== prepared.session ||
    runtime.session.protocol !== prepared.protocol ||
    runtime.state.world.当前层数 !== prepared.cursor.floor ||
    runtime.state.network.本地玩家ID !== prepared.cursor.owner
  )
    return;
  controller.cursor = prepared.cursor;
  controller.baselineRequired = false;
  prepared.world = runtime.state.world;
  prepared.dungeon = prepared.world.地牢;
  prepared.epoch = getWorldFloorEpoch(runtime);
  prepared.attributes = prepared.actor.attributes;
  prepared.committed = true;
}

/** Replay each original name once through the original mute/volume/50ms-throttled manager. */
export function presentNetworkAudioFeedback(runtime, prepared) {
  if (!prepared?.committed || prepared.played) return;
  prepared.played = true;
  const controller = prepared.controller;
  const current = () =>
    !controller.disposed &&
    controllers.get(runtime) === controller &&
    controller.generation === prepared.generation &&
    controller.cursor === prepared.cursor &&
    networkEnabled(runtime) &&
    runtime.session.ready !== false &&
    runtime.state === prepared.state &&
    runtime.state.world === prepared.world &&
    prepared.world.地牢 === prepared.dungeon &&
    prepared.world.当前层数 === prepared.cursor.floor &&
    runtime.state.network.本地玩家ID === prepared.cursor.owner &&
    getLocalActor(runtime) === prepared.actor &&
    prepared.actor.attributes === prepared.attributes &&
    runtime.session === prepared.session &&
    runtime.session.protocol === prepared.protocol &&
    getWorldFloorEpoch(runtime) === prepared.epoch;
  for (const event of prepared.events) {
    if (!current()) return;
    try {
      runtime.data.音效管理器.播放音效(event.name);
    } catch (error) {
      runtime.platform.console?.warn?.('联机原音效播放失败', error);
    }
  }
}
