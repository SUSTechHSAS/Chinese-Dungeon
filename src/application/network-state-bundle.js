import { getLocalActor, isRuntimeBackedLocalActor } from './actor-directory.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { commitNetworkFusion } from './network-fusion.js';
import { createPlayerAttributes } from '../state/defaults.js';
import { createNetworkStateCodec } from './network-state-codec.js';
import { withNetworkConstructionState } from './network-construction.js';
import {
  prepareNetworkFloor,
  prepareNetworkWorldUpdate,
  createNetworkWorldIndex,
  assertNetworkWorldMonsterLinks,
} from '../features/network/state-world.js';
import {
  mergeNetworkSelf,
  prepareNetworkPrivateGraph,
  PRIVATE_GRAPH_FIELDS,
  validateNetworkSelfReferences,
} from '../features/network/state-self.js';
import { validateStateMessage } from '../features/network/state-messages.js';
import {
  COMPACT_MONSTERS_CAPABILITY,
  resolveCompactMonsterSlots,
} from '../features/network/compact-monster-state.js';
import { reconcileSnapshotPosition } from './move-prediction.js';
import { captureNetworkMovementPresentation } from './network-movement-presentation.js';
import {
  installNetworkEquipmentAnimation,
  prepareNetworkEquipmentAnimation,
  commitNetworkEquipmentAnimation,
} from './network-equipment-animation.js';
import {
  commitNetworkEquipmentPage,
  displayedEquipmentPage,
  installNetworkEquipmentPage,
} from './network-equipment-page.js';
import { hostStateKey } from '../features/network/host-state-data.js';
import { cancelLocalNetworkTransition } from './network-transition.js';
import { queueLocalNetworkFloorSwitchPresentation } from './network-floor-switch.js';
import {
  prepareNetworkFloorDisplayCache,
  clearNetworkFloorDisplayCache,
} from './network-floor-display-cache.js';
import { refreshNetworkConveyors } from './conveyors.js';
import { selectRemotePlayers } from '../features/network/remote-player-presence.js';
import { mergeRemotePlayers } from '../features/network/party.js';
import { presentLocalNetworkState } from './network-state-presentation.js';
import { mergePublicPlayerPets, validatePublicPetWorld } from '../features/network/pet-presence.js';
import { validatePublicPlayerLights, copyPublicPlayerLights } from '../features/network/player-light.js';
import { markLocalIlluminationStale } from './lighting.js';
import { installNetworkInputFeedback } from './network-input-feedback.js';
import { commitNetworkPlayerLifecycle, installNetworkPlayerLifecycle } from './network-player-lifecycle.js';
import { commitNetworkTeamRecoveryState } from './network-team-recovery.js';
import { commitNetworkEndingState, installNetworkEnding, syncNetworkEnding } from './network-ending.js';
import { presentNetworkDowned } from '../ui/network-state.js';
import { ENDING_DEFEAT_CAPABILITY } from '../features/network/ending-state.js';
import { GAME_SETUP_CAPABILITY } from '../features/network/game-setup.js';
import { CHALLENGE_STATE_CAPABILITY } from '../features/network/challenge-state.js';
import { PICKUP_FEEDBACK_CAPABILITY } from '../features/network/pickup-receipts.js';
import { AUDIO_FEEDBACK_CAPABILITY } from '../features/network/audio-receipts.js';
import {
  installAudioFeedback,
  prepareNetworkAudioFeedback,
  commitNetworkAudioFeedback,
  presentNetworkAudioFeedback,
} from './audio-feedback.js';
import { TELEPORT_POINTS_CAPABILITY } from '../features/network/teleport-state.js';
import { syncNetworkTeleportMenu } from './network-teleport.js';
import {
  installPickupFeedback,
  prepareNetworkPickupFeedback,
  commitNetworkPickupFeedback,
  presentNetworkPickupFeedback,
} from './pickup-animation.js';
import {
  PLAYER_EXPLORATION_CAPABILITY,
  preparePlayerExplorationCellFlags,
} from '../features/network/player-exploration.js';
import { prepareWorldRecipeKnowledge, notifyWorldRecipeKnowledgeChanged } from './world-recipe-knowledge.js';
import {
  retainNetworkPrivateWorldLinks,
  relinkNetworkPrivateWorldLinks,
  validateNetworkPrivateWorldLinks,
} from './network-private-world-links.js';

const states = new WeakMap(),
  installed = new WeakSet();
const worldFields = [
  '当前层数',
  '地牢大小',
  '地牢',
  '房间列表',
  '门实例列表',
  '上锁房间列表',
  '已访问房间',
  '已揭示洞穴格子',
  '地牢生成方式',
  '房间地图',
  '所有怪物',
  '所有计时器',
  '当前天气效果',
  '所有传送门',
  '怪物状态表',
  '红蓝开关状态',
  '绿紫开关状态',
];
const playerFields = {
  spawnPosition: '玩家初始位置',
  attributes: '玩家属性',
  initialAttributes: '初始玩家属性',
  permanentBuffs: '永久Buffs',
  profession: '玩家职业',
  inventoryCapacity: '最大背包容量',
  equipmentCapacity: '最大装备槽数量',
  equipmentPage: '当前装备页',
  equipmentPageSize: '装备栏每页装备数',
  equipmentPageLimit: '最大装备页',
};

function forkConstructionState(runtime, self, message, full, recipeKnowledge) {
  const current = runtime.state;
  let randomState = (message.rev + 1) >>> 0;
  const world = {
    ...current.world,
    所有计时器: [],
    怪物状态表: new WeakMap(),
    门实例列表: new Map(full ? [] : current.world.门实例列表),
    当前层数: full ? message.floor.层数 : current.world.当前层数,
  };
  const player = {
    ...current.player,
    ...projectPlayerFields(self),
    玩家: { ...self.position },
    玩家仆从列表: [],
    宠物状态表: new WeakMap(),
  };
  const { recipeKnowledge: _knowledge, gameSetup, customMap, ...settings } = full ? message.settings : {};
  const game = {
    ...current.game,
    ...(full ? structuredClone(settings) : {}),
    ...(full
      ? {
          联机开局配置: structuredClone(gameSetup ?? null),
          联机自制地图: structuredClone(customMap ?? null),
          联机自制地图玩家: null,
        }
      : {}),
    ...(recipeKnowledge ? { 已发现的程序生成配方: recipeKnowledge.discoveredRecipes } : {}),
    prng: () => (randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0) / 2 ** 32,
  };
  return {
    ...current,
    world,
    player,
    game,
    input: { ...current.input },
    ui: { ...current.ui },
    network: { ...current.network },
  };
}

function projectPlayerFields(self, patch = null) {
  const player = {};
  for (const [key, field] of Object.entries(playerFields)) {
    if (patch && !Object.hasOwn(patch, key)) continue;
    const value = structuredClone(self[key]);
    if (key === 'attributes' || key === 'initialAttributes')
      player[field] = { ...createPlayerAttributes(), ...value };
    else if (key === 'permanentBuffs') player[field] = { ...value, 已获得效果: new Set(value.已获得效果) };
    else player[field] = value;
  }
  return player;
}

function remoteLightsChanged(before, after) {
  const lights = new Map();
  for (const player of before ?? []) if (player.light) lights.set(player.id, player);
  for (const player of after ?? []) {
    if (!player.light) continue;
    const old = lights.get(player.id);
    if (
      !old || old.x !== player.x || old.y !== player.y ||
      old.light.radius !== player.light.radius || old.light.floor !== player.light.floor
    ) return true;
    lights.delete(player.id);
  }
  return lights.size > 0;
}

function ensureWritable(target, patch) {
  for (const key of Object.keys(patch)) {
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    if (descriptor && (!Object.hasOwn(descriptor, 'value') || descriptor.writable === false))
      throw new TypeError(`Network state cannot replace field: ${key}`);
  }
}

/** Prepare every domain and validate shared references before touching the published runtime. */
export function prepareLocalNetworkState(runtime, event, message, { validated = false } = {}) {
  const allowMonsterReuse = runtime.session?.hasCapability?.(COMPACT_MONSTERS_CAPABILITY) === true;
  if (!validated) {
    const problem = validateStateMessage(event, message, { allowMonsterReuse });
    if (problem) throw new TypeError(problem);
  }
  const full = event === 'stateSnapshot';
  const current = runtime.state,
    actor = getLocalActor(runtime),
    previous = states.get(runtime);
  const baseWorld = current.world,
    baseDungeon = current.world.地牢;
  const fromFloor = current.world.当前层数;
  if (!isRuntimeBackedLocalActor(runtime, actor))
    throw new TypeError('Network hydration requires the connected local actor');
  if (!full && (!previous || previous.dungeon !== current.world.地牢))
    throw new TypeError('A complete state snapshot is required before updates');
  let monsterRecords = previous?.monsterRecords;
  let sameWorldEntities = false;
  const timerRecords = full ? message.floor.地图数据.序列化物品列表 : message.world?.计时器物品;
  const timerKey = allowMonsterReuse && timerRecords ? hostStateKey(timerRecords) : previous?.timerKey;
  if (allowMonsterReuse) {
    if (full) {
      monsterRecords = structuredClone(message.floor.地图数据.序列化怪物列表);
    } else if (message.world) {
      sameWorldEntities =
        timerKey === previous.timerKey &&
        message.world.活跃怪物.length === monsterRecords?.length &&
        message.world.活跃怪物.every((record) => record === null);
      monsterRecords = resolveCompactMonsterSlots(
        structuredClone(message.world.活跃怪物),
        monsterRecords,
      );
      message = { ...message, world: { ...message.world, 活跃怪物: monsterRecords } };
    }
  }
  const self = mergeNetworkSelf(full ? null : previous.self, message.self);
  if (
    !full &&
    Object.hasOwn(message.world ?? {}, '挑战状态列表') &&
    runtime.session?.hasCapability?.(CHALLENGE_STATE_CAPABILITY) !== true
  )
    throw new TypeError('A negotiated native challenge-state capability is required before hydration');
  if (self.pickups !== undefined && runtime.session?.hasCapability?.(PICKUP_FEEDBACK_CAPABILITY) !== true)
    throw new TypeError('A negotiated native pickup-feedback capability is required before hydration');
  if (self.audio !== undefined && runtime.session?.hasCapability?.(AUDIO_FEEDBACK_CAPABILITY) !== true)
    throw new TypeError('A negotiated native audio-feedback capability is required before hydration');
  if (self.teleports !== undefined && runtime.session?.hasCapability?.(TELEPORT_POINTS_CAPABILITY) !== true)
    throw new TypeError('A negotiated native teleport-point capability is required before hydration');
  if (self.teleport !== null && runtime.session?.hasCapability?.(TELEPORT_POINTS_CAPABILITY) !== true)
    throw new TypeError('A negotiated native teleport-point capability is required before warp receipts');
  if (runtime.session?.hasCapability?.(TELEPORT_POINTS_CAPABILITY) === true && self.teleports === undefined)
    throw new TypeError('A complete private teleport-point snapshot is required before updates');
  const explorationEnabled = runtime.session?.hasCapability?.(PLAYER_EXPLORATION_CAPABILITY) === true;
  const recipientId = full ? message.玩家ID : current.network.本地玩家ID;
  // Only a live, adjacent Host publication in the same world may retain visual motion.
  // Reconnect/resync snapshots intentionally omit this receipt, even on the same floor/seed.
  const continuous =
    full &&
    previous != null &&
    message.continuationOf === previous.rev &&
    recipientId === current.network.本地玩家ID &&
    fromFloor === message.floor.层数 &&
    current.world.地牢生成方式 === (message.floor.地图数据.地牢生成方式 || 'default') &&
    previous.dungeon === baseDungeon;
  const floorChanged =
    full &&
    Boolean(previous) &&
    recipientId === current.network.本地玩家ID &&
    fromFloor !== message.floor.层数;
  if (
    self.teleport !== null &&
    (self.teleport.actorId !== recipientId ||
      self.teleport.floor !== (full ? message.floor.层数 : current.world.当前层数))
  )
    throw new TypeError('Teleport receipt belongs to another actor or floor');
  if (
    self.pickups !== undefined &&
    (self.pickups.actorId !== recipientId ||
      self.pickups.floor !== (full ? message.floor.层数 : current.world.当前层数))
  )
    throw new TypeError('Pickup feedback belongs to another actor or floor');
  if (
    self.audio !== undefined &&
    (self.audio.owner !== recipientId ||
      self.audio.floor !== (full ? message.floor.层数 : current.world.当前层数))
  )
    throw new TypeError('Audio feedback belongs to another actor or floor');
  if (self.exploration && !explorationEnabled)
    throw new TypeError('A negotiated native exploration capability is required before hydration');
  if (explorationEnabled && !self.exploration)
    throw new TypeError('A complete private exploration snapshot is required before updates');
  if (self.exploration && self.exploration.actorId !== recipientId)
    throw new TypeError('Player exploration belongs to another actor or floor');
  if (
    full &&
    message.settings.gameSetup !== undefined &&
    runtime.session?.hasCapability?.(GAME_SETUP_CAPABILITY) !== true
  )
    throw new TypeError('A negotiated native game-setup capability is required before hydration');
  if (self.ending?.version === 2 && runtime.session?.hasCapability?.(ENDING_DEFEAT_CAPABILITY) !== true)
    throw new TypeError('A negotiated native defeat capability is required before hydration');
  if (
    self.ending?.version === 2 &&
    (self.ending.floor !== (full ? message.floor.层数 : current.world.当前层数) ||
      !self.ending.participants.some(
        (member) => member.id === (full ? message.玩家ID : current.network.本地玩家ID),
      ))
  )
    throw new TypeError('Native defeat must belong to this current-floor recipient');
  const recipeKnowledge =
    full && (Object.hasOwn(message.settings, 'recipeKnowledge') || runtime.data.融合配方列表 !== undefined)
      ? prepareWorldRecipeKnowledge(runtime, message.settings.recipeKnowledge ?? { version: 1, recipes: [] })
      : null;
  const graphChanged = full || PRIVATE_GRAPH_FIELDS.some((key) => Object.hasOwn(message.self ?? {}, key));
  let worldChanged = full || Boolean(message.world);
  const stage = graphChanged || worldChanged
    ? forkConstructionState(runtime, self, message, full, recipeKnowledge)
    : { world: current.world, player: projectPlayerFields(self, message.self ?? {}) };
  let graph = previous?.graph,
    worldItems = previous?.worldItems,
    worldIndex,
    codec;
  if (graphChanged || worldChanged) {
    const initial = full ? new Map() : new Map([...previous.worldItems, ...previous.graph.items]);
    withNetworkConstructionState(runtime, stage, () => {
      codec = createNetworkStateCodec(runtime, actor, stage, initial);
      if (!graphChanged && message.world)
        retainNetworkPrivateWorldLinks(codec, self, graph, previous.worldItems, current.world, message.world);
      if (graphChanged)
        graph = prepareNetworkPrivateGraph(codec, self, actor, full ? new Map() : previous.graph.items);
      if (full) prepareNetworkFloor(codec, message.floor);
      else if (message.world)
        prepareNetworkWorldUpdate(codec, message.world, current.world, {
          retainEntities: sameWorldEntities && !graphChanged,
          previousMonsterRecords: allowMonsterReuse ? previous.monsterRecords : null,
        });
      else stage.world = current.world;
      // Any old references in unchanged world roots are read-only throughout preparation.
      if (worldChanged) {
        worldIndex = createNetworkWorldIndex(stage.world);
        worldItems = worldIndex.items;
      }
      const links = relinkNetworkPrivateWorldLinks(
        runtime.types.自定义NPC,
        graph,
        worldItems,
        full ? null : previous,
        stage.world,
        current.world,
        worldIndex,
      );
      if (links.changed) {
        stage.world = links.world;
        worldChanged = true;
        worldIndex = createNetworkWorldIndex(stage.world);
        worldItems = worldIndex.items;
      }
      validateNetworkPrivateWorldLinks(
        runtime.types.自定义NPC,
        self,
        graph,
        worldItems,
        stage.world,
        worldIndex,
      );
      if (worldChanged) assertNetworkWorldMonsterLinks(worldIndex, stage.world);
    });
  } else stage.world = current.world;
  validateNetworkSelfReferences(self, stage.world, recipientId, {
    validateExploration: worldChanged || self.exploration !== previous?.self.exploration,
  });
  if (
    self.teleport !== null &&
    (self.teleport.x >= stage.world.地牢大小 || self.teleport.y >= stage.world.地牢大小)
  )
    throw new TypeError('Teleport receipt is outside the current floor');
  if (
    self.pickups?.events.some((event) => event.x >= stage.world.地牢大小 || event.y >= stage.world.地牢大小)
  )
    throw new TypeError('Pickup feedback is outside the current floor');
  validatePublicPetWorld(message.players, stage.world);
  validatePublicPlayerLights(message.players, stage.world);
  const playerPatch = {},
    gamePatch = {},
    worldPatch = {};
  for (const [key, field] of Object.entries(playerFields))
    if (full || Object.hasOwn(message.self ?? {}, key)) playerPatch[field] = stage.player[field];
  if (graphChanged) {
    Object.assign(playerPatch, {
      玩家背包: graph.inventory,
      玩家装备: graph.equipment,
      玩家状态: graph.statuses,
      宠物状态表: graph.petStatuses,
      当前出战宠物列表: graph.pets,
    });
    Object.assign(gamePatch, {
      当前激活卷轴列表: graph.scrolls,
      融合区物品: graph.fusion,
      fusionGoldQuantities: graph.gold,
      融合结果: graph.fusionPreview ?? null,
    });
  }
  if (full || message.self?.statistics) {
    Object.assign(playerPatch, {
      玩家总移动回合数: self.statistics.totalTurns,
      玩家死亡次数: self.statistics.deathCount,
      玩家总受到伤害: self.statistics.totalDamageTaken,
      跟踪玩家怪物数: self.statistics.trackingMonsterCount ?? 0,
    });
    worldPatch.已击杀怪物数 = self.statistics.kills ?? 0;
  }
  if (full || message.self?.lastDeath !== undefined) gamePatch.上次死亡地点 = structuredClone(self.lastDeath);
  if (full || message.self?.checkpoint !== undefined) gamePatch.已使用存档点 = self.checkpoint;
  const teleportsChanged = full || Object.hasOwn(message.self ?? {}, 'teleports');
  const teleportChanged = full || Object.hasOwn(message.self ?? {}, 'teleport');
  const warpCompleted =
    !full &&
    self.teleport?.phase === 'completed' &&
    (previous?.self.teleport?.sequence !== self.teleport.sequence ||
      previous?.self.teleport?.phase !== 'completed');
  if (teleportsChanged) worldPatch.传送点列表 = structuredClone(self.teleports ?? []);
  if (worldChanged) for (const key of worldFields) worldPatch[key] = stage.world[key];
  const explorationChanged = full || Object.hasOwn(message.self ?? {}, 'exploration');
  let explorationFlags;
  if (self.exploration) {
    const revealedCells = explorationChanged
      ? new Set(self.exploration.revealedCells)
      : current.world.已揭示洞穴格子;
    if (worldChanged || explorationChanged) {
      worldPatch.已访问房间 = explorationChanged
        ? new Set(self.exploration.visitedRooms)
        : current.world.已访问房间;
      worldPatch.已揭示洞穴格子 = revealedCells;
    }
    explorationFlags = preparePlayerExplorationCellFlags(
      stage.world.地牢,
      current.world.已揭示洞穴格子,
      revealedCells,
      { full, dirtyCells: message.world?.脏单元格 },
    );
  }
  const displayCache = prepareNetworkFloorDisplayCache(runtime, previous, self, {
    full,
    recipientId,
    settings: full ? message.settings : undefined,
    nextWorld: stage.world,
  });
  if (full || displayCache.layers !== current.world.所有地牢层) worldPatch.所有地牢层 = displayCache.layers;
  if (full) {
    const { recipeKnowledge: _knowledge, gameSetup, customMap, ...settings } = message.settings;
    Object.assign(
      gamePatch,
      structuredClone(settings),
      {
        联机开局配置: structuredClone(gameSetup ?? null),
        联机自制地图: structuredClone(customMap ?? null),
        联机自制地图玩家: null,
      },
      recipeKnowledge
        ? {
            已发现的程序生成配方: recipeKnowledge.discoveredRecipes,
            // Generated-but-unknown recipes are Host-private. Do not retain a previous room's list.
            程序生成配方列表: [],
          }
        : {},
    );
    worldPatch.怪物动画状态 = new WeakMap();
  }
  if (full || worldChanged || message.self?.summons)
    playerPatch.玩家仆从列表 = self.summons.map((index) => stage.world.所有怪物[index]);
  const random = full ? message.floor.随机数状态 : message.world?.随机数状态;
  if (random !== undefined) gamePatch.随机数状态 = structuredClone(random);
  const downedChanged = (full && !continuous) || self.downed !== previous?.self.downed;
  const endingChanged =
    (full && !continuous) || hostStateKey(self.ending) !== hostStateKey(previous?.self.ending);
  if (downedChanged || endingChanged || self.ending?.active)
    gamePatch.游戏状态 = self.ending?.active ? '胜利' : self.downed ? '死亡界面' : '游戏中';
  const oldPosition = actor.position;
  if (!full && worldChanged) {
    for (const monster of stage.world.所有怪物) {
      if (monster.仇恨 === stage.player.玩家) monster.仇恨 = oldPosition;
      if (monster.主人 === stage.player.玩家) monster.主人 = oldPosition;
    }
  }
  const nextPlayers =
    message.players === undefined
      ? current.network.其他玩家列表
      : mergePublicPlayerPets(
          full ? [] : current.network.其他玩家列表,
          mergeRemotePlayers(
            full ? [] : current.network.其他玩家列表,
            selectRemotePlayers(copyPublicPlayerLights(message.players), () =>
              full ? message.玩家ID : current.network.本地玩家ID,
            ),
            runtime.platform.now(),
          ),
          runtime.platform.now(),
        );
  for (const [target, patch] of [
    [current.player, playerPatch],
    [current.game, gamePatch],
    [current.world, worldPatch],
  ])
    ensureWritable(target, patch);
  let committed = false,
    presented = false;
  const oldStatuses = actor.statuses,
    oldMonsters = current.world.所有怪物;
  const oldPlayers = current.network.其他玩家列表,
    oldHealth = actor.attributes.当前生命值;
  const lightChanged =
    (nextPlayers !== oldPlayers && remoteLightsChanged(oldPlayers, nextPlayers)) ||
    (message.self?.attributes && self.attributes.视野加成 !== previous?.self.attributes.视野加成);
  const monsterVisualKeys = full
    ? (monsterRecords ?? message.floor.地图数据.序列化怪物列表).map(hostStateKey)
    : message.world
      ? message.world.活跃怪物.map((record, index) =>
          record === previous.monsterRecords?.[index]
            ? previous.monsterVisualKeys[index]
            : hostStateKey(record),
        )
      : previous.monsterVisualKeys;
  const movementView = captureNetworkMovementPresentation(runtime, actor, {
    nextWorld: stage.world,
    previousMonsterKeys: full ? null : previous?.monsterVisualKeys,
    nextMonsterKeys: monsterVisualKeys,
  });
  const equipmentAnimation = prepareNetworkEquipmentAnimation(runtime, actor, graph, self, {
    full,
    graphChanged,
    ackSeq: message.ackSeq,
  });
  const pickupFeedback = prepareNetworkPickupFeedback(runtime, {
    full,
    self,
    world: stage.world,
    rev: message.rev,
    ackSeq: message.ackSeq,
  });
  const audioFeedback = prepareNetworkAudioFeedback(runtime, {
    full,
    self,
    world: stage.world,
    rev: message.rev,
  });
  return {
    full,
    continuous,
    graphChanged,
    worldChanged,
    explorationChanged,
    downedChanged,
    endingChanged,
    self,
    oldStatuses,
    oldMonsters,
    oldPlayers,
    oldHealth,
    trackingChanged: full || actor.trackingMonsterCount !== (self.statistics.trackingMonsterCount ?? 0),
    killsChanged: full || current.world.已击杀怪物数 !== (self.statistics.kills ?? 0),
    movementView,
    equipmentAnimation,
    pickupFeedback,
    audioFeedback,
    floorChanged,
    fromFloor,
    toFloor: full ? message.floor.层数 : fromFloor,
    playersChanged: full || message.players !== undefined,
    positionChanged: full || message.self?.position !== undefined,
    warpCompleted,
    mapViewChanged: false,
    commit() {
      if (
        committed ||
        runtime.state !== current ||
        states.get(runtime) !== previous ||
        current.world !== baseWorld ||
        current.world.地牢 !== baseDungeon
      )
        throw new Error('Prepared network state is no longer current');
      recipeKnowledge?.assertCurrent();
      explorationFlags?.assertWritable();
      const mapState = current.render?.大地图状态;
      const mapViewChanged =
        mapState != null &&
        mapState.当前查看楼层 !== stage.world.当前层数 &&
        !displayCache.layers.has(mapState.当前查看楼层);
      if (mapViewChanged) ensureWritable(mapState, { 当前查看楼层: stage.world.当前层数 });
      // Prediction is touched only after all fallible decoding/validation has succeeded.
      const position = full
        ? { ...self.position }
        : reconcileSnapshotPosition(runtime, actor, {
            rev: message.rev,
            ackSeq: message.ackSeq,
            ...(message.self?.position ? { 位置: self.position } : {}),
          }).位置;
      this.positionChanged =
        full || Boolean(position && (position.x !== oldPosition.x || position.y !== oldPosition.y));
      if (full && !continuous) cancelLocalNetworkTransition(runtime);
      Object.assign(current.world, worldPatch);
      explorationFlags?.commit();
      if (mapViewChanged) mapState.当前查看楼层 = current.world.当前层数;
      this.mapViewChanged = mapViewChanged;
      const beforeEquipmentPage = displayedEquipmentPage(runtime, actor);
      Object.assign(current.player, playerPatch);
      commitNetworkEquipmentPage(runtime, actor, message.ackSeq, full && !continuous);
      this.equipmentPageChanged = displayedEquipmentPage(runtime, actor) !== beforeEquipmentPage;
      Object.assign(current.game, gamePatch);
      if (runtime.session.hasCapability?.('developer-tools-v1') && (full || message.self?.attributes)) {
        current.game.开发者模式 = self.attributes.开发者模式 === true;
        current.editor.调试无限生命 =
          self.attributes.开发者模式 === true && self.attributes.调试无限生命 === true;
        current.editor.调试无限能量 =
          self.attributes.开发者模式 === true && self.attributes.调试无限能量 === true;
      }
      recipeKnowledge?.commit();
      if (full) current.player.玩家 = stage.player.玩家;
      else if (position) Object.assign(oldPosition, position);
      if (full) current.network.本地玩家ID = message.玩家ID;
      current.network.其他玩家列表 = nextPlayers;
      // Authority is committed before presentation. A DOM/conveyor failure cannot retain old light.
      if (
        full ||
        graphChanged ||
        worldChanged ||
        explorationChanged ||
        downedChanged ||
        this.positionChanged ||
        lightChanged ||
        this.equipmentPageChanged ||
        message.self?.equipmentPage !== undefined ||
        message.self?.equipmentCapacity !== undefined
      )
        markLocalIlluminationStale(runtime);
      if (downedChanged || endingChanged) current.ui.死亡界面已显示 = self.downed && !self.ending?.active;
      if (full) {
        if (!continuous) current.game.moveQueue = [];
        current.player.玩家正在钩索 = false;
        current.player.玩家正在传送 = false;
        current.player.玩家动画状态 = { 正在动画: false };
      }
      commitNetworkFusion(runtime, self.fusion, message.ackSeq, { full: full && !continuous, graphChanged });
      states.set(runtime, {
        rev: message.rev,
        self,
        graph,
        worldItems,
        dungeon: current.world.地牢,
        monsterRecords,
        timerKey,
        monsterVisualKeys,
        displayCacheScope: displayCache.scope,
      });
      committed = true;
      commitNetworkAudioFeedback(runtime, audioFeedback);
      commitNetworkPickupFeedback(runtime, pickupFeedback);
      commitNetworkEquipmentAnimation(runtime, equipmentAnimation);
      commitNetworkPlayerLifecycle(runtime, {
        full: full && !continuous,
        downedChanged,
        downed: self.downed,
      });
      commitNetworkTeamRecoveryState(runtime, { full, downedChanged, downed: self.downed });
      commitNetworkEndingState(runtime, {
        full: full && !continuous,
        endingChanged,
        ending: self.ending,
        ackSeq: message.ackSeq,
      });
      return this;
    },
    present() {
      if (!committed) throw new Error('Network state must be committed before presentation');
      if (presented) return;
      presented = true;
      if (floorChanged) queueLocalNetworkFloorSwitchPresentation(runtime, fromFloor, message.floor.层数);
      const randomState = current.game.随机数状态;
      try {
        if (worldChanged) refreshNetworkConveyors(runtime, worldItems.values());
        try {
          presentLocalNetworkState(runtime, this, message);
          if (full || this.mapViewChanged) runtime.rules.worldMap?.更新大地图楼层显示?.call(void 0);
        } finally {
          // Receipt cursors were committed already. An unrelated HUD error must not erase a pickup.
          presentNetworkPickupFeedback(runtime, pickupFeedback);
        }
      } finally {
        // Native inventory/fusion previews consume the shared PRNG. Hydration's presentation is
        // not a world turn and must not advance the authoritative random cursor just restored.
        presentNetworkAudioFeedback(runtime, audioFeedback);
        current.game.随机数状态 = randomState;
        try {
          if (full || downedChanged || endingChanged)
            presentNetworkDowned(runtime.platform.document, self.downed && !self.ending?.active);
        } finally {
          // A generic HUD failure must not suppress this independently committed private result.
          try {
            if (recipeKnowledge) notifyWorldRecipeKnowledgeChanged(runtime);
            syncNetworkEnding(runtime);
            syncNetworkTeleportMenu(runtime, {
              full,
              pointsChanged: teleportsChanged,
              teleportChanged,
              teleport: self.teleport,
            });
          } finally {
            if (full)
              runtime.events?.emit?.('network:game-setup', {
                gameSetup: current.game.联机开局配置,
                customMap: current.game.联机自制地图,
                profession: self.profession,
                activeGenerator: current.world.地牢生成方式,
              });
          }
        }
      }
    },
  };
}

export function applyLocalNetworkState(runtime, event, message) {
  const prepared = prepareLocalNetworkState(runtime, event, message, {
    validated: runtime.session?.validatesServerMessages === true,
  });
  prepared.commit();
  try {
    withMultiplayerPresentationBatch(runtime, () => prepared.present());
  } catch (error) {
    // State is already complete. A DOM failure must not retry an action or replay its effects.
    runtime.platform.console?.warn?.('联机状态已恢复，界面刷新失败', error);
    runtime.events?.emit?.('network:presentation-error', { event, error });
  }
}

export function installNetworkState(runtime) {
  if (typeof runtime.session?.hasCapability !== 'function' || installed.has(runtime)) return;
  installed.add(runtime);
  installNetworkPlayerLifecycle(runtime);
  installNetworkInputFeedback(runtime);
  installNetworkEquipmentPage(runtime, markLocalIlluminationStale);
  installNetworkEquipmentAnimation(runtime);
  installPickupFeedback(runtime);
  installAudioFeedback(runtime);
  installNetworkEnding(runtime);
  runtime.events?.on?.('protocol:reset', () => {
    states.delete(runtime);
    clearNetworkFloorDisplayCache(runtime);
  });
  for (const event of ['stateSnapshot', 'stateUpdate'])
    runtime.session.on(event, (data) => applyLocalNetworkState(runtime, event, data), { protocol: 2 });
}
