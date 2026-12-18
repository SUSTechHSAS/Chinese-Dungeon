import { createPlayerState } from '../features/player/context.js';
import { normalizeGameSetup } from '../features/network/game-setup.js';
import {
  checkpointPlayerFields,
  checkpointSetFields,
  checkpointItemRecords,
  checkpointActorRecords,
  checkpointEngineActor,
  checkpointEngineIsObserver,
} from '../persistence/host-checkpoint.js';
import { localPlayerFields } from './player-context.js';
import { getLocalActor, isRuntimeBackedLocalActor } from './actor-directory.js';
import { createNetworkStateCodec } from './network-state-codec.js';
import { withNetworkConstructionState } from './network-construction.js';
import { prepareNetworkFloor } from '../features/network/state-world.js';
import { canEquipPetItem, validatePetEquipmentSlot } from '../features/pets/equipment.js';
import { isSupportedWorldActorPet } from './world-actor-pets.js';
import { initializeRandomForRuntime } from './seeded-random.js';
import { restorePetEquipmentReferences } from '../persistence/pets.js';
import { prepareHostInteractionSources } from './host-interactions.js';
import { prepareWorldRecipeKnowledge } from './world-recipe-knowledge.js';
import { checkpointFusionRoots } from '../persistence/host-fusion.js';
import { restoreCell } from '../features/persistence/cells.js';
import {
  classifyStairPlaceholderIdentity,
  isNamedStairPlaceholderIdentity,
  customMapStairIdentity,
} from '../features/world/stair-placeholder-identity.js';
import { getItemOwner } from '../features/items/ownership.js';
import { resolveSurvivalCompoundRef, restoreSurvivalCompoundState } from './world-survival-compounds.js';
import {
  stageRestoredWorldSurvivalCompoundBackups,
  getWorldSurvivalCompoundBackups,
} from './world-survival-stone.js';

const floorFields = [
  '房间列表',
  '上锁房间列表',
  '已访问房间',
  '房间地图',
  '门实例列表',
  '所有怪物',
  '所有计时器',
  '怪物状态表',
  '怪物动画状态',
  '当前天气效果',
  '地牢生成方式',
  '已揭示洞穴格子',
];
const requireValue = (value, message) => {
  if (!value) throw new TypeError(`Host checkpoint: ${message}`);
  return value;
};
const namedStairIds = { has: isNamedStairPlaceholderIdentity };
const own = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const mapSize = Object.getOwnPropertyDescriptor(Map.prototype, 'size').get;
const emptyNativeStairData = (value) => {
  try {
    return (
      value != null &&
      Object.getPrototypeOf(value) === Map.prototype &&
      Reflect.ownKeys(value).length === 0 &&
      value.get === Map.prototype.get &&
      value.set === Map.prototype.set &&
      value[Symbol.iterator] === Map.prototype[Symbol.iterator] &&
      Object.getOwnPropertyDescriptor(Map.prototype, 'size').get === mapSize &&
      Reflect.apply(mapSize, value, []) === 0
    );
  } catch {
    return false;
  }
};

function playerState(record) {
  const state = createPlayerState();
  for (const field of checkpointPlayerFields) state[field] = structuredClone(record.state[field]);
  state.teleportPoints = structuredClone(record.teleportPoints ?? []);
  state.lastMoveDirection =
    record.lastMoveDirection ??
    state.movementHistory.findLast((direction) => ['上', '下', '左', '右'].includes(direction)) ??
    null;
  for (const field of checkpointSetFields) state[field] = new Set(state[field]);
  state.permanentBuffs.已获得效果 = new Set(state.permanentBuffs.已获得效果);
  state.downed = record.downed;
  return state;
}

function nativeCheckpointFloorData(runtime, data, floor) {
  const isStair = (record) => record.类名 === 'Object' && record.配置?.类型 === '楼梯',
    namedStairSources = new Map(),
    cellTypes = runtime.data.单元格类型,
    upstairs = cellTypes.楼梯上楼,
    downstairs = cellTypes.楼梯下楼,
    generationMode = data.地牢生成方式;
  requireValue(
    !data.序列化物品列表.some((record) => isStair(record) || namedStairIds.has(record.唯一标识符串)),
    'a stair placeholder cannot be a world timer',
  );
  const ground = data.序列化地上物品.filter((record) => {
    if (!isStair(record)) return true;
    let kind = [upstairs, downstairs].find((tag) => record.唯一标识符串 === `Symbol(楼梯_${tag})`);
    const id = record.唯一标识符串;
    if (namedStairIds.has(id)) {
      const config = record.配置,
        { x, y } = config,
        cell = data.序列化地牢格子[y]?.[x];
      kind = cell?.类型;
      const mode = classifyStairPlaceholderIdentity(id, kind, floor, generationMode, upstairs, downstairs);
      requireValue(
        !namedStairSources.has(id) &&
          (mode === 'cave' ||
            mode === 'maze' ||
            (mode === 'custom' && id === customMapStairIdentity(kind, floor, x, y))) &&
          Number.isSafeInteger(x) &&
          Number.isSafeInteger(y) &&
          cell &&
          (cell.关联物品标识 == null || cell.关联物品标识 === id) &&
          typeof config.图标 === 'string' &&
          cell.关联物品图标 === config.图标 &&
          config.能否拾起 === false &&
          config.是否正常物品 === false &&
          config.已装备 === false &&
          config.数据 &&
          Object.getPrototypeOf(config.数据) === Object.prototype &&
          Object.keys(config.数据).length === 0,
        'named stair placeholder has no unique original floor-mode cell',
      );
      namedStairSources.set(
        id,
        Object.freeze({
          id,
          x,
          y,
          kind,
          mode,
          generationMode,
          record,
          cell,
          icon: config.图标,
          recordKey: JSON.stringify(record),
          cellKey: JSON.stringify(cell),
        }),
      );
    }
    requireValue(
      kind !== undefined && data.序列化地牢格子.some((row) => row.some((cell) => cell.类型 === kind)),
      'stair placeholder has no matching native floor cell',
    );
    const { x, y } = record.配置;
    if (x != null || y != null)
      requireValue(
        Number.isSafeInteger(x) && Number.isSafeInteger(y) && data.序列化地牢格子[y]?.[x]?.类型 === kind,
        'stair placeholder coordinates disagree with its floor',
      );
    // Native stairs deliberately share Symbol.for IDs across floors. They are
    // not inventory items: restoreFloorGrid builds a distinct native placeholder
    // on each cell. Do not preload them into the global true-item identity map.
    return false;
  });
  let grid = data.序列化地牢格子;
  for (const [y, row] of data.序列化地牢格子.entries())
    for (const [x, cell] of row.entries())
      if (namedStairIds.has(cell?.关联物品标识)) {
        const source = namedStairSources.get(cell.关联物品标识);
        requireValue(
          source && source.cell === cell && source.x === x && source.y === y,
          'named stair placeholder is referenced by a second floor cell',
        );
        // The checkpoint decoder rebuilds native placeholders per cell, not in
        // the network codec's one-floor named source map. Preserve the saved
        // explicit ID only in its pin until that native cell has been restored.
        if (grid === data.序列化地牢格子) grid = grid.slice();
        if (grid[y] === row) grid[y] = row.slice();
        const native = { ...cell };
        delete native.关联物品标识;
        grid[y][x] = native;
      }
  return { data: { ...data, 序列化地上物品: ground, 序列化地牢格子: grid }, namedStairSources };
}

function restorePrivateItems(runtime, codec, record, state, floors) {
  const items = new Map(record.items.map((data) => [data.唯一标识符串, codec.decodeItem(data)]));
  const get = (id) => requireValue(items.get(id), `unresolved private item: ${id}`);
  state.inventory = new Map(
    record.inventory.map((id) => {
      const item = get(id);
      return [item.唯一标识, item];
    }),
  );
  const equipped = new Set();
  state.equipment = new Map(
    record.equipment.map(({ slot, id }) => {
      const item = get(id);
      item.已装备 = true;
      item.装备槽位 = slot;
      equipped.add(item);
      return [slot, item];
    }),
  );
  state.activeScrolls = new Set((record.activeScrolls ?? []).map((id) => get(id)));
  for (const item of items.values())
    if (!equipped.has(item)) {
      item.已装备 = false;
      item.装备槽位 = null;
    }
  state.activePets = record.pets.map((id) => {
    const pet = get(id);
    // A deployed pet can stay behind when its owner changes floors. Only
    // the live arrival/AI path may move it (e.g. with a teleport accessory).
    requireValue(
      isSupportedWorldActorPet(runtime, pet) &&
        pet.是否已放置 === true &&
        Number.isSafeInteger(pet.层数) &&
        Object.hasOwn(floors, pet.层数),
      'invalid deployed native pet',
    );
    const grid = floors[pet.层数].序列化地牢格子;
    requireValue(
      Number.isSafeInteger(pet.x) &&
        Number.isSafeInteger(pet.y) &&
        pet.x >= 0 &&
        pet.y >= 0 &&
        pet.y < grid.length &&
        pet.x < grid[pet.y].length,
      'pet outside floor',
    );
    return pet;
  });
  const pets = [...items.values()].filter((item) => item instanceof runtime.types.宠物);
  requireValue(
    record.petState.length === pets.length && record.petState.every((entry) => pets.includes(get(entry.id))),
    'missing native pet state',
  );
  for (const pet of pets) {
    requireValue(isSupportedWorldActorPet(runtime, pet), 'unsupported pet type');
    requireValue(state.activePets.includes(pet) === (pet.是否已放置 === true), 'inconsistent pet membership');
    const slots = {};
    for (const [slot, id] of Object.entries(pet.自定义数据.get('装备标识') || {})) {
      requireValue(!validatePetEquipmentSlot(pet, slot), 'invalid pet equipment slot');
      const item = id === null ? null : get(id);
      if (item) {
        requireValue(
          state.inventory.get(item.唯一标识) === item &&
            canEquipPetItem(slot, item, runtime.types) &&
            !equipped.has(item),
          'pet equipment must be uniquely owned in the hidden inventory',
        );
        equipped.add(item);
        item.是否隐藏 = true;
      }
      slots[slot] = item;
    }
    pet.自定义数据.set('装备', slots);
    pet.自定义数据.delete('装备记录');
  }
  for (const entry of record.petStatuses)
    requireValue(pets.includes(get(entry.pet)), 'status target is not a private pet');
  return items;
}

/** Rebind complete, already-validated arena roots without placing or starting
 * any effect. Stairs remain their original per-cell native placeholders. */
function restoreSurvivalBackups(runtime, saved, stage, codec) {
  if (![3, 4, 5, 6, 7, 8].includes(saved.version) || saved.interactions.version !== 8) return;
  const arena = saved.interactions.survival.arena;
  stage.game.生存挑战激活 = arena !== null;
  if (!arena) {
    stage.game.生存挑战备份单元格 = [];
    stageRestoredWorldSurvivalCompoundBackups(stage.game, []);
    return;
  }
  const floor = requireValue(stage.world.所有地牢层.get(arena.floor), 'survival arena floor is missing');
  requireValue(stage.world.地牢 === floor.地牢数组, 'survival arena is not the active native floor');
  for (const group of arena.compounds ?? []) restoreSurvivalCompoundState(runtime, floor, group);
  const decodeBackup = (backup) => {
    let item =
      backup.itemId === null
        ? null
        : requireValue(codec.instances.get(backup.itemId), 'survival backup item root is missing');
    if (backup.itemValue) {
      const value = backup.itemValue,
        cellTypes = runtime.data.单元格类型;
      requireValue(
        classifyStairPlaceholderIdentity(
          value.id,
          value.kind,
          arena.floor,
          floor.地牢生成方式,
          cellTypes.楼梯上楼,
          cellTypes.楼梯下楼,
        ) !== null &&
          (!namedStairIds.has(value.id) || !codec.instances.has(value.id)),
        'survival stair identity is not an original per-cell floor source',
      );
      const cell = restoreCell(
        { 类型: value.kind, 背景类型: backup.背景类型, 关联物品图标: value.图标 },
        backup.x,
        backup.y,
        codec.instances,
        new Map(),
        floor.门实例列表,
        codec.ports,
      );
      item = cell.关联物品;
      requireValue(
        item && Object.getPrototypeOf(item) === Object.prototype && item.类型 === '楼梯',
        'survival stair did not restore its original native placeholder',
      );
      Object.assign(item, {
        唯一标识: Symbol.for(value.id.slice(7, -1)),
        x: value.x,
        y: value.y,
        图标: value.图标,
        显示图标: value.显示图标,
      });
      if (runtime.players.localIsObserver === true) item.使用 = () => false;
    }
    const door =
      backup.doorId === null
        ? null
        : requireValue(
            [...floor.门实例列表.values()].find((value) => String(value.唯一标识) === backup.doorId),
            'survival registered door root is missing',
          );
    const marker = door ? door.唯一标识 : backup.标识 === null ? null : Symbol.for(backup.标识.slice(7, -1));
    requireValue(
      backup.标识 === null ? marker === null : String(marker) === backup.标识,
      'survival backup marker changed while decoding',
    );
    // restoreCell resolves registered doors only. A sealed ring can also carry
    // a validated native non-door marker; restore its symbol on the sealed cell
    // as well as in the backup, without placing any hidden item or monster.
    const sealedCell = requireValue(floor.地牢数组[backup.y]?.[backup.x], 'survival sealed cell is missing');
    sealedCell.标识 = marker;
    const monster =
      backup.monsterIndex === null && backup.giantPart == null
        ? null
        : requireValue(
            resolveSurvivalCompoundRef(runtime, floor, backup),
            'survival backup member reference is missing',
          );
    return {
      x: backup.x,
      y: backup.y,
      类型: backup.类型,
      背景类型: backup.背景类型,
      墙壁: { ...backup.墙壁 },
      关联物品: item,
      关联怪物: monster,
      颜色索引: backup.颜色索引,
      标识: marker,
    };
  };
  stage.game.生存挑战备份单元格 = arena.backups.map(decodeBackup);
  stageRestoredWorldSurvivalCompoundBackups(stage.game, (arena.extraBackups ?? []).map(decodeBackup));
}

function isStashedMonster(stage, monster, floor) {
  return (
    stage.game.生存挑战激活 === true &&
    stage.world.当前层数 === floor &&
    [...stage.game.生存挑战备份单元格, ...getWorldSurvivalCompoundBackups(stage.game)].some(
      (backup) => backup.关联怪物 === monster && backup.x === monster.x && backup.y === monster.y,
    )
  );
}

/** All fallible native decoding runs detached. No player registration, item binding or live status
 * is created here. Reusing the detached entity codec does not grant its presentation DTOs authority.
 */
export function prepareHostCheckpointWorld(runtime, saved) {
  const local = getLocalActor(runtime),
    previous = runtime.state;
  requireValue(
    isRuntimeBackedLocalActor(runtime, local) &&
      local.id === saved.localId &&
      (runtime.players.localIsObserver === true) === checkpointEngineIsObserver(saved),
    'runtime-local identity mismatch',
  );
  requireValue(
    !saved.game.游戏版本 || saved.game.游戏版本 <= runtime.data.游戏版本,
    'game version is newer than this runtime',
  );
  const actorRecords = checkpointActorRecords(saved),
    states = new Map(actorRecords.map((record) => [record.id, playerState(record)]));
  // Pre-extension engine checkpoints keep the original local/global save entry. Extra bodies
  // never inherit it: destinations belong to their own record, or start empty on old saves.
  if (checkpointEngineActor(saved).teleportPoints === undefined)
    states.get(saved.localId).teleportPoints = structuredClone(saved.game.传送点列表 ?? []);
  const game = saved.game,
    currentFloor = game.所有地牢层数据[game.当前层数];
  const fusionRoots = checkpointFusionRoots(saved);
  const recipeKnowledge = prepareWorldRecipeKnowledge(
    runtime,
    {
      version: 1,
      recipes: game.配方信息?.已发现的程序生成配方 ?? [],
    },
    [3, 4, 5, 6, 7, 8].includes(saved.version) && [7, 8].includes(saved.interactions.version)
      ? { staticRecipes: saved.interactions.fusion.staticRecipes }
      : {},
  );
  const stage = {
    ...previous,
    player: { ...previous.player },
    world: {
      ...previous.world,
      当前层数: game.当前层数,
      地牢大小: currentFloor.序列化地牢格子.length,
      地牢: [],
      所有怪物: [],
      所有计时器: [],
      所有地牢层: new Map(),
      怪物引入计划: new Map(),
      门实例列表: new Map(),
      房间列表: [],
      房间地图: [],
      上锁房间列表: [],
      当前天气效果: [],
      所有传送门: [],
      怪物状态表: new WeakMap(),
      怪物动画状态: new WeakMap(),
      传送点列表: structuredClone(game.传送点列表 || []),
      已击杀怪物数: game.游戏统计.已击杀怪物数,
      跳过怪物回合剩余次数: saved.execution.skipMonsterTurns,
    },
    game: {
      ...previous.game,
      自定义全局设置: structuredClone(game.自定义全局设置),
      自定义游戏设置: structuredClone(game.自定义游戏设置),
      联机开局配置: normalizeGameSetup(game.联机开局配置),
      联机自制地图: structuredClone(game.联机自制地图 ?? null),
      联机自制地图玩家: structuredClone(game.联机自制地图玩家 ?? null),
      游戏设置: structuredClone(previous.game.游戏设置),
      当前游戏种子: game.当前游戏种子,
      游戏开始时间: game.游戏开始时间,
      是否是自定义关卡: saved.execution.customLevel,
      游戏状态: saved.execution.gameState,
      教程阶段: game.教程.阶段,
      最高教程阶段: game.教程.最高阶段,
      是否为教程层: game.教程.是否教程层,
      程序生成配方列表: structuredClone(game.配方信息?.程序生成配方列表 || []),
      已发现的程序生成配方: recipeKnowledge.discoveredRecipes,
      生存挑战激活: false,
      生存挑战备份单元格: [],
      NPC互动中: false,
      当前NPC: null,
      融合区物品: [null, null, null, null],
      融合结果: null,
      moveQueue: [],
      胜利条件提示元素组: Object.fromEntries(
        Object.keys(previous.game.胜利条件提示元素组 || {}).map((key) => [key, null]),
      ),
    },
    input: { ...previous.input, 钩索移动定时器: null },
    ui: {
      ...previous.ui,
      日志历史: structuredClone(game.UI.日志历史 || []),
      hud模式: game.UI.hud模式,
      显示模式: game.UI.显示模式,
      死亡界面已显示: false,
    },
    render: {
      ...previous.render,
      地图标记: new Map(
        Object.entries(game.地图标记 || {}).map(([key, value]) => [Number(key), structuredClone(value)]),
      ),
    },
    editor: { ...previous.editor },
    network: { ...previous.network, 其他玩家列表: [] },
  };
  const syncLocal = () => {
    for (const [field, domain, key] of localPlayerFields)
      stage[domain][key] = states.get(saved.localId)[field];
  };
  syncLocal();
  let codec;
  const privateItems = new Map(),
    mercenaryUnits = new Map(),
    corrosionSources = new Map(),
    corrosionOwners = new Map();
  withNetworkConstructionState(runtime, stage, () => {
    initializeRandomForRuntime(runtime, game.当前游戏种子);
    // A fresh process has an empty introduction plan. Rebuild it at the original seed boundary;
    // the saved live RNG cursor is restored below after all candidate decoding is complete.
    runtime.rules.spawning.生成怪物引入计划.call(undefined);
    codec = createNetworkStateCodec(runtime, local, stage);
    const arena =
      [3, 4, 5, 6, 7, 8].includes(saved.version) && saved.interactions.version === 8
        ? saved.interactions.survival.arena
        : null;
    const hiddenMonsters = new Set(
      [...(arena?.backups ?? []), ...(arena?.extraBackups ?? [])]
        .filter((backup) => backup.monsterIndex !== null)
        .map((backup) => backup.monsterIndex),
    );
    codec.ports.shouldAttachMonster = (_monster, index) =>
      !arena || stage.world.当前层数 !== arena.floor || !hiddenMonsters.has(index);
    // Decode all records before links so embedded records cannot invent a second gear instance.
    for (const actor of actorRecords)
      for (const record of checkpointItemRecords(actor.items).values()) codec.decodeItem(record);
    for (const actor of actorRecords)
      privateItems.set(
        actor.id,
        restorePrivateItems(runtime, codec, actor, states.get(actor.id), game.所有地牢层数据),
      );
    syncLocal();
    for (const source of saved.sources) codec.decodeItem(source.record);
    const floors = Object.entries(game.所有地牢层数据).sort(
      ([a], [b]) => Number(a === String(game.当前层数)) - Number(b === String(game.当前层数)),
    );
    for (const [key, data] of floors) {
      stage.world.怪物状态表 = new WeakMap();
      stage.world.怪物动画状态 = new WeakMap();
      const preparedFloor = nativeCheckpointFloorData(runtime, data, Number(key));
      prepareNetworkFloor(codec, {
        层数: Number(key),
        地图数据: { ...preparedFloor.data, 所有传送门: [] },
        开关: { redBlue: game.红蓝开关状态, greenPurple: game.绿紫开关状态 },
      });
      for (const source of preparedFloor.namedStairSources.values()) {
        const { x, y, id, kind, mode, generationMode, icon } = source,
          cell = stage.world.地牢[y]?.[x],
          stairs = cell?.关联物品;
        requireValue(
          stage.world.当前层数 === Number(key) &&
            stage.world.地牢生成方式 === (generationMode || 'default') &&
            data.地牢生成方式 === generationMode &&
            data.序列化地牢格子[y]?.[x] === source.cell &&
            data.序列化地上物品.includes(source.record) &&
            JSON.stringify(source.record) === source.recordKey &&
            JSON.stringify(source.cell) === source.cellKey &&
            source.record.唯一标识符串 === id &&
            source.record.配置.x === x &&
            source.record.配置.y === y &&
            source.record.配置.图标 === icon &&
            classifyStairPlaceholderIdentity(
              id,
              kind,
              Number(key),
              stage.world.地牢生成方式,
              runtime.data.单元格类型.楼梯上楼,
              runtime.data.单元格类型.楼梯下楼,
            ) === mode &&
            Object.getPrototypeOf(cell ?? {}) === runtime.types.单元格.prototype &&
            own(cell, 'x') === x &&
            own(cell, 'y') === y &&
            own(cell, '类型') === kind &&
            stairs &&
            Object.getPrototypeOf(stairs) === Object.prototype &&
            own(stairs, '类型') === '楼梯' &&
            own(stairs, '能否拾起') === false &&
            own(stairs, '是否正常物品') === false &&
            own(stairs, '已装备') === false &&
            own(stairs, '图标') === icon &&
            own(stairs, '显示图标') === icon &&
            emptyNativeStairData(own(stairs, '自定义数据')) &&
            own(stairs, '唯一标识') === Symbol.for(`楼梯_${kind}`) &&
            getItemOwner(stairs) === undefined &&
            !stage.world.所有计时器.includes(stairs) &&
            !codec.instances.has(id),
          'named stair decoding changed its native per-cell placeholder',
        );
        // restoreCell intentionally reconstructs independent per-cell placeholders.
        // Keep the proven original ID on this detached cell, outside the true-item map.
        Object.assign(stairs, { x, y, 唯一标识: Symbol.for(id.slice(7, -1)) });
        if (runtime.players.localIsObserver === true) stairs.使用 = () => false;
      }
      const floor = {
        地牢数组: stage.world.地牢,
        玩家位置: structuredClone(data.玩家位置),
        玩家初始位置: structuredClone(data.玩家初始位置),
      };
      for (const field of floorFields) floor[field] = stage.world[field];
      stage.world.所有地牢层.set(Number(key), floor);
      requireValue(
        floor.所有怪物.length === data.序列化怪物列表.length,
        'monster decoding must retain exact indexes',
      );
      for (const row of floor.地牢数组)
        for (const cell of row) {
          requireValue(typeof cell.关联怪物 !== 'number', 'unresolved cell monster index');
          // Old campaigns may still contain forced, single-player wormholes on cached floors.
          if (runtime.players.localIsObserver && runtime.types.隐形虫洞陷阱 &&
              cell.关联物品 instanceof runtime.types.隐形虫洞陷阱) {
            cell.关联物品 = null;
            if (cell.类型 === runtime.data.单元格类型.物品)
              cell.类型 = cell.关联怪物 ? runtime.data.单元格类型.怪物 : null;
          }
        }
    }
    const privateWaterTimers = [];
    for (const actorRecord of actorRecords) {
      const actorState = states.get(actorRecord.id);
      for (const entry of actorRecord.timedItems ?? []) {
        const item = codec.instances.get(entry.id),
          floor = stage.world.所有地牢层.get(entry.floor);
        requireValue(
          item instanceof runtime.types.物品 && item.更新倒计时 === runtime.types.物品.prototype.更新倒计时,
          'private water timer is not a native inventory item',
        );
        const data = item.自定义数据,
          mute = data?.get?.('静默回合');
        requireValue(
          actorState.inventory.get(item.唯一标识) === item &&
            (actorState.equipment.get(item.装备槽位) === item || item.已装备 !== true) &&
            Object.getPrototypeOf(data ?? {}) === Map.prototype &&
            (!data.has('静默回合') || (Number.isSafeInteger(mute) && mute >= 0 && mute <= 30)) &&
            Array.isArray(floor?.所有计时器) &&
            Number.isSafeInteger(entry.index),
          'private water timer does not match the restored inventory item',
        );
        privateWaterTimers.push({ item, floor, index: entry.index });
      }
    }
    for (const timer of privateWaterTimers.sort((a, b) => a.index - b.index)) {
      const timers = timer.floor.所有计时器;
      requireValue(
        !timers.includes(timer.item) && timer.index >= 0 && timer.index <= timers.length,
        'private water timer duplicated or displaced a native timer',
      );
      timers.splice(timer.index, 0, timer.item);
    }
    // Old floors can also contain unattached trap timers. Preserve the saved indices
    // until private timer restoration has completed, then prune in place on each floor.
    if (runtime.players.localIsObserver && runtime.types.隐形虫洞陷阱) {
      for (const floor of stage.world.所有地牢层.values()) {
        const timers = floor.所有计时器;
        for (let i = timers.length - 1; i >= 0; i--)
          if (timers[i] instanceof runtime.types.隐形虫洞陷阱) timers.splice(i, 1);
      }
    }
    stage.world.所有传送门 = (game.所有传送门 || []).map((record) =>
      requireValue(codec.instances.get(record.唯一标识符串), 'unresolved portal'),
    );
    restoreSurvivalBackups(runtime, saved, stage, codec);
    restorePetEquipmentReferences(codec.instances, runtime.types, { restoreItem: codec.decodeItem });
    // Constructor suppression is a preparation flag, not a change to the saved item's rules.
    for (const [id, record] of checkpointItemRecords(saved)) {
      const item = codec.instances.get(id);
      if (item) item.玩家放置 = record.配置.玩家放置;
    }
    // Prepared network statuses are discarded, not converted into executable statuses.
    stage.world.怪物状态表 = new WeakMap();
    syncLocal();
    stage.game.随机数状态 = saved.execution.randomState;
    for (const entry of saved.mercenaries ?? []) {
      const state = states.get(entry.ownerId);
      let unit;
      if (entry.phase === 'active') {
        const floor = stage.world.所有地牢层.get(entry.ref.floor);
        unit = floor.所有怪物[entry.ref.index];
        requireValue(
          Object.getPrototypeOf(unit) === runtime.types.佣兵单位.prototype &&
            unit.当前生命值 > 0 &&
            unit.生命周期 > 0 &&
            (floor.地牢数组[unit.y]?.[unit.x]?.关联怪物 === unit ||
              isStashedMonster(stage, unit, entry.ref.floor)),
          'invalid live native mercenary',
        );
        state.summons.push(unit);
        unit.层数 = entry.ref.floor;
      } else {
        // Its saved coordinates belong to the departure floor, not to a cell
        // in the destination. Decode under that detached floor without placing.
        const departure = stage.world.所有地牢层.get(entry.travel.fromFloor),
          oldFields = {
            当前层数: stage.world.当前层数,
            地牢: stage.world.地牢,
            地牢大小: stage.world.地牢大小,
          };
        for (const field of floorFields) oldFields[field] = stage.world[field];
        try {
          for (const field of floorFields) stage.world[field] = departure[field];
          stage.world.当前层数 = entry.travel.fromFloor;
          stage.world.地牢 = departure.地牢数组;
          stage.world.地牢大小 = departure.地牢数组.length;
          unit = codec.decodeMonster(entry.unit);
          requireValue(
            Object.getPrototypeOf(unit) === runtime.types.佣兵单位.prototype,
            'invalid detached native mercenary',
          );
        } finally {
          Object.assign(stage.world, oldFields);
        }
        unit.层数 = entry.travel.fromFloor;
      }
      requireValue(
        unit.生命周期 > 0 &&
          unit.当前生命值 > 0 &&
          unit.跟随层数 ===
            (entry.phase === 'active'
              ? saved.game.所有地牢层数据[entry.ref.floor].序列化怪物列表[entry.ref.index].配置.跟随层数
              : entry.unit.配置.跟随层数),
        'mercenary budget changed while decoding',
      );
      unit.主人 = state.position;
      mercenaryUnits.set(entry.id, unit);
    }
    // Every floor retains its own inert native map roots. Decoded presentation
    // statuses are discarded on all floors before any executable status birth;
    // the current world points at its actual cached floor's map, not a scratch map.
    for (const floor of stage.world.所有地牢层.values()) floor.怪物状态表 = new WeakMap();
    stage.world.怪物状态表 = stage.world.所有地牢层.get(game.当前层数).怪物状态表;
    stage.game.随机数状态 = saved.execution.randomState;
    for (const entry of saved.summons) {
      const minion = stage.world.所有地牢层.get(entry.floor).所有怪物[entry.index];
      const state = states.get(entry.ownerId);
      requireValue(
        minion instanceof runtime.types.骷髅仆从 &&
          minion.生命周期 > 0 &&
          minion.当前生命值 > 0 &&
          (stage.world.地牢[minion.y]?.[minion.x]?.关联怪物 === minion ||
            isStashedMonster(stage, minion, entry.floor)),
        'invalid live skeleton',
      );
      minion.主人 = state.position;
      minion.层数 = entry.floor;
      state.summons.push(minion);
    }
    // All item identities now exist. Restore ordered/shared NPC data before any
    // ownership/status binding or execution cursor captures these native Maps.
    prepareHostInteractionSources(runtime, saved, codec.instances);
    const statusRecords = [
      ...actorRecords.flatMap((a) =>
        [...a.statuses, ...a.petStatuses].map((status) => ({ status, ownerId: a.id })),
      ),
      ...saved.monsters.filter((m) => m.status),
      ...(saved.mercenaries ?? [])
        .filter((entry) => entry.phase === 'arrival' && entry.state.status)
        .map((entry) => entry.state),
    ];
    const resolve = (ref) => {
      if (ref.kind === 'corrosion-source')
        return requireValue(corrosionSources.get(ref.id), 'unresolved native corrosion source');
      if (ref.kind === 'item')
        return requireValue(codec.instances.get(ref.id), 'unresolved native item source');
      if (ref.kind === 'actor')
        return requireValue(states.get(ref.id), 'unresolved native actor source').position;
      if (ref.kind === 'monster')
        return requireValue(
          resolveSurvivalCompoundRef(
            runtime,
            stage.world.所有地牢层.get(ref.floor),
            ref.partIndex === undefined
              ? { monsterIndex: ref.index, giantPart: null }
              : { monsterIndex: null, giantPart: { headIndex: ref.index, partIndex: ref.partIndex } },
          ),
          'unresolved native monster source',
        );
      if (ref.kind === 'mercenary')
        return requireValue(mercenaryUnits.get(ref.id), 'unresolved native mercenary source');
      if (ref.kind === 'value') return ref.value;
      return { x: ref.x, y: ref.y };
    };
    for (const { status, ownerId, floor, index, partIndex } of statusRecords) {
      if (status.worldSnare) {
        const proof = status.worldSnare,
          trap = codec.instances.get(proof.sourceId),
          origin = stage.world.所有地牢层.get(proof.floor);
        requireValue(
          ownerId === null &&
            Object.getPrototypeOf(trap) === runtime.types.渔网陷阱?.prototype &&
            trap.当被收集 === runtime.types.渔网陷阱.prototype.当被收集 &&
            trap.移除自身 === runtime.types.渔网陷阱.prototype.移除自身 &&
            String(trap.唯一标识) === proof.sourceId &&
            trap.x === proof.x &&
            trap.y === proof.y &&
            trap.自定义数据 instanceof Map &&
            trap.自定义数据.get('牵制回合') === status.持续时间 &&
            origin?.地牢数组[proof.y]?.[proof.x]?.关联物品 !== trap &&
            !origin?.所有计时器.includes(trap),
          'world snare source must stay a consumed original trap',
        );
      }
      if (status.source?.kind === 'corrosion-source') {
        const record = status.source;
        requireValue(
          ownerId === record.ownerId && states.has(ownerId),
          'corrosion source recipient changed while preparing',
        );
        if (!corrosionSources.has(record.id)) {
          const source = new runtime.types.腐蚀怪物({
            强化: record.enhanced,
            腐蚀强度: record.strength,
            腐蚀持续: record.duration,
          });
          requireValue(
            Object.getPrototypeOf(source) === runtime.types.腐蚀怪物.prototype &&
              source.x === null &&
              source.y === null &&
              source.应用效果 === runtime.types.腐蚀怪物.prototype.应用效果 &&
              source.移除效果 === runtime.types.腐蚀怪物.prototype.移除效果 &&
              source.腐蚀强度 === record.strength &&
              source.腐蚀持续 === record.duration,
            'corrosion source did not restore the original effect type',
          );
          corrosionSources.set(record.id, source);
          corrosionOwners.set(record.id, ownerId);
        }
      }
      if (status.source) {
        const source = resolve(status.source);
        if (ownerId === saved.localId)
          requireValue(
            typeof source?.应用效果 === 'function' && typeof source?.移除效果 === 'function',
            'local status source lacks native effect methods',
          );
        if (source instanceof runtime.types.药水类) {
          const owner =
            actorRecords.find((actor) => privateItems.get(actor.id).has(String(source.唯一标识)))?.id ??
            saved.sources.find((entry) => entry.record.唯一标识符串 === String(source.唯一标识))?.ownerId;
          // The original giant-part receive leaf creates an independent head
          // status in the local engine context, retaining the incoming body's
          // genuine potion source. Hydration must not rebind that source or
          // replay receive/stack to make its two native owners artificially equal.
          const forwardedGiant =
            [3, 4, 5, 6, 7, 8].includes(saved.version) &&
            saved.interactions.version === 8 &&
            saved.interactions.survival.version === 2 &&
            partIndex === undefined &&
            ownerId === saved.localId &&
            game.所有地牢层数据[floor]?.序列化怪物列表[index]?.类名 === '巨人怪物' &&
            actorRecords.some((actor) => actor.id === owner && actor.id !== saved.localId);
          requireValue(
            !owner || owner === ownerId || forwardedGiant,
            'potion status source belongs to another actor',
          );
          requireValue(
            ownerId === saved.localId || !(source instanceof runtime.types.硫酸药水) || owner === ownerId,
            'remote acid-potion source must have an explicit native owner',
          );
        }
      }
    }
    // Source construction is detached hydration, not another random/game action.
    stage.game.随机数状态 = saved.execution.randomState;
  });
  const patches = {};
  for (const domain of ['world', 'player', 'game', 'input', 'ui', 'render', 'editor', 'network']) {
    patches[domain] = {};
    for (const [key, value] of Object.entries(stage[domain])) {
      const descriptor = Object.getOwnPropertyDescriptor(previous[domain], key);
      if (descriptor && (!Object.hasOwn(descriptor, 'value') || descriptor.writable === false)) {
        requireValue(previous[domain][key] === value, `cannot replace immutable ${domain}.${key}`);
      } else patches[domain][key] = value;
    }
  }
  return {
    previous,
    stage,
    states,
    privateItems,
    fusionRoots,
    items: codec.instances,
    mercenaries: mercenaryUnits,
    corrosionSources,
    corrosionOwners,
    publish() {
      recipeKnowledge.assertCurrent();
      // The legacy binding registry retains the original domain owners. Replacing runtime.state
      // would split console/inline commands from the game. Publish fresh fields into those owners.
      for (const [domain, patch] of Object.entries(patches)) Object.assign(previous[domain], patch);
      if ([3, 4, 5, 6, 7, 8].includes(saved.version) && saved.interactions.version === 8)
        stageRestoredWorldSurvivalCompoundBackups(previous.game, getWorldSurvivalCompoundBackups(stage.game));
      recipeKnowledge.commit();
      codec.ports.world = previous.world;
      codec.ports.render = previous.render;
      stage.world = previous.world;
      stage.render = previous.render;
    },
  };
}
