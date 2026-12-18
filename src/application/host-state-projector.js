import { getLocalActor } from './actor-directory.js';
import { listWorldActors } from './world-actors.js';
import { listPublicWorldPets } from './world-pet-presence.js';
import { publicWorldPlayerLight } from './world-player-light.js';
import { peekWorldActorFusion } from './world-actor-fusion.js';
import { getItemOwner } from '../features/items/ownership.js';
import { encodeArmorCharges } from '../features/player/armor-charge-data.js';
import { serializeItem } from '../features/persistence/items.js';
import { matchesNetworkTerrain, serializeCell } from '../features/persistence/cells.js';
import { serializeFloor } from '../features/persistence/floors.js';
import { serializeMonster } from '../persistence/monster-codec.js';
import { cloneHostData } from '../features/network/host-state-data.js';
import { createCapturedFloorSharing } from '../features/network/captured-floor-sharing.js';
import { createCapturedMonsterMotion } from '../features/network/captured-monster-motion.js';
import { beginCapturedWorldEffects } from '../features/network/captured-world-effects.js';
import { validateNetworkSelfReferences } from '../features/network/state-self.js';
import { getWorldEndingView } from './world-final-ending.js';
import { captureWorldRecipeKnowledge } from './world-recipe-knowledge.js';
import { shouldTickWorldSurvivalSource, shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import {
  classifyStairPlaceholderIdentity,
  isNamedStairPlaceholderIdentity,
  customMapStairIdentity,
} from '../features/world/stair-placeholder-identity.js';
import { capturePlayerExploration, collectTeamExploration } from '../features/network/player-exploration.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { captureActorPickupFeedback } from './pickup-animation.js';
import { captureWorldTeleportState } from './world-teleport-points.js';
import { captureActorAudioFeedback } from './audio-feedback.js';
import { isChaosRift } from '../features/monsters/chaos-rift-lifecycle.js';
import { encodeTimedMonsterReferences } from '../features/persistence/timed-monsters.js';

const requireValue = (value, message) => {
  if (!value) throw new TypeError(message);
  return value;
};
const emptyFusion = () => ({ items: [null, null, null, null], gold: [0, 0, 0, 0] });
const namedStairIds = { has: isNamedStairPlaceholderIdentity };
const stairFields = [
  '唯一标识',
  'x',
  'y',
  '图标',
  '显示图标',
  '类型',
  '能否拾起',
  '是否正常物品',
  '已装备',
  '自定义数据',
  '使用',
  '获取名称',
];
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

/**
 * Capture a live rules world, not a checkpoint. Codecs receive strict detached ports: a failed
 * entity or reference fails the publication instead of filtering away a cell, monster or item.
 * The common floor is serialized ONCE for all receivers; private graphs remain actor-indexed.
 */
export function createRuntimeStateCapture(runtime) {
  const centipedes = new WeakMap();
  const beginFloorSharing = createCapturedFloorSharing();
  const beginMonsterMotion = createCapturedMonsterMotion();
  const explorationMemory = new WeakMap();
  let nextCentipede = 0;
  const centipedeIdentity = (entity) => {
    if (typeof entity.存档ID === 'string' && entity.存档ID) return entity.存档ID;
    let id = centipedes.get(entity);
    if (!id) {
      if (!Number.isSafeInteger(++nextCentipede)) throw new RangeError('Centipede identity exhausted');
      centipedes.set(entity, (id = `host-centipede:${nextCentipede}`));
    }
    return id;
  };
  return function capture(actorIds) {
    const state = runtime.state,
      world = state.world,
      game = state.game,
      directory = runtime.players,
      local = getLocalActor(runtime);
    const dungeon = world.地牢,
      size = world.地牢大小,
      floorNumber = world.当前层数,
      generationMode = world.地牢生成方式,
      epoch = getWorldFloorEpoch(runtime),
      types = runtime.types,
      runtimeData = runtime.data,
      cellTypes = runtimeData.单元格类型,
      upstairs = cellTypes.楼梯上楼,
      downstairs = cellTypes.楼梯下楼,
      Cell = types.单元格;
    requireValue(!runtime.state.network?.联机模式, 'A network client cannot publish a rules-host world');
    requireValue(
      Number.isSafeInteger(size) &&
        size > 0 &&
        size <= 512 &&
        dungeon.length === size &&
        dungeon.every((row) => Array.isArray(row) && row.length === size),
      'A complete native square floor is required',
    );
    const actors = runtime.players.list(),
      bodies = new Map(actors.map((actor) => [actor.id, actor]));
    requireValue(
      Array.isArray(actorIds) &&
        new Set(actorIds).size === actorIds.length &&
        actorIds.every((id) => bodies.has(id)),
      'Unknown or repeated private actor',
    );
    // The completed display remembers former teammates, without owning their actor/item graph.
    // Same-body native forgets (eerie regeneration/respawn) still invalidate those remembered keys.
    const remembered = explorationMemory.get(dungeon);
    const previousExploration =
      remembered?.floor === floorNumber && remembered.mode === generationMode ? remembered : null;
    const carriedExploration = {
      visitedRooms: new Set(previousExploration?.visitedRooms ?? []),
      revealedCells: new Set(previousExploration?.revealedCells ?? []),
    };
    const personalExploration = new WeakMap();
    const histories = actors.map((actor) => {
      const currentHistory = {};
      for (const key of ['visitedRooms', 'revealedCells']) {
        requireValue(actor[key] instanceof Set, 'Native actor exploration requires its own history');
        const history = new Set(actor[key]);
        for (const entry of previousExploration?.personal.get(actor)?.[key] ?? [])
          if (!history.has(entry)) carriedExploration[key].delete(entry);
        currentHistory[key] = history;
      }
      personalExploration.set(actor, currentHistory);
      return currentHistory;
    });
    // First-entry energy/challenges continue reading unchanged native personal actor histories.
    const displayExploration = collectTeamExploration([...histories, carriedExploration]);
    const sharing = beginFloorSharing({
      world,
      dungeon,
      size,
      floor: floorNumber,
      mode: generationMode,
    });
    const wallType = cellTypes.墙壁;
    const defaultColor = runtimeData.颜色表.length;
    const unchangedTerrain = (cell, record) => matchesNetworkTerrain(cell, record, wallType, defaultColor);
    const visualEffects = beginCapturedWorldEffects(
      runtime,
      {
        world,
        dungeon,
        size,
        floor: floorNumber,
        mode: generationMode,
        epoch,
      },
      () =>
        !runtime.disposed &&
        runtime.state === state &&
        state.world === world &&
        world.地牢 === dungeon &&
        world.地牢大小 === size &&
        world.当前层数 === floorNumber &&
        world.地牢生成方式 === generationMode &&
        getWorldFloorEpoch(runtime) === epoch,
    );
    const ids = new Map(),
      symbols = new Map(),
      serialized = new Map(),
      serializing = new Set();
    const namedStairSources = new Map();
    const requireNamedStairSource = (id) => {
      const source = namedStairSources.get(id),
        fields = source && Object.getOwnPropertyDescriptors(source.item),
        cellFields = source && Object.getOwnPropertyDescriptors(source.cell);
      requireValue(
        source &&
          runtime.state.world === world &&
          world.地牢 === dungeon &&
          world.当前层数 === floorNumber &&
          world.地牢大小 === size &&
          world.地牢生成方式 === generationMode &&
          runtime.types === types &&
          types.单元格 === Cell &&
          runtime.data === runtimeData &&
          runtimeData.单元格类型 === cellTypes &&
          cellTypes.楼梯上楼 === upstairs &&
          cellTypes.楼梯下楼 === downstairs &&
          classifyStairPlaceholderIdentity(
            id,
            source.kind,
            floorNumber,
            generationMode,
            upstairs,
            downstairs,
          ) === source.mode &&
          dungeon[source.y]?.[source.x] === source.cell &&
          Object.getPrototypeOf(source.cell) === Cell.prototype &&
          cellFields.x?.value === source.x &&
          cellFields.y?.value === source.y &&
          cellFields.类型?.value === source.kind &&
          cellFields.关联物品?.value === source.item &&
          Object.getPrototypeOf(source.item) === Object.prototype &&
          source.fields.every(
            ([key, value]) =>
              Object.hasOwn(fields[key] ?? {}, 'value') && Object.is(fields[key].value, value),
          ) &&
          emptyNativeStairData(source.data) &&
          ids.get(id) === source.item &&
          !privateOwners.has(source.item) &&
          getItemOwner(source.item) === undefined &&
          !world.所有计时器.includes(source.item),
        'Native named stair source changed during projection',
      );
      return source;
    };
    const identity = (item) => {
      const uid = item?.唯一标识;
      if (typeof item !== 'object' || typeof uid !== 'symbol')
        throw new TypeError('Native item identity is missing');
      const known = symbols.get(uid);
      if (known !== undefined && ids.get(known) === item) return known;
      const id = known ?? String(uid);
      const other = ids.get(id);
      if (id.length > 256 || (other !== undefined && other !== item))
        throw new TypeError('Native item wire identity collision');
      if (other === undefined) ids.set(id, item);
      if (known === undefined) symbols.set(uid, id);
      return id;
    };
    const strictConsole = {
      log() {},
      warn(...args) {
        throw new TypeError(args.map(String).join(' '));
      },
      error(...args) {
        throw new TypeError(args.map((value) => value?.message ?? String(value)).join(' '));
      },
    };
    const itemPorts = {
      types: runtime.types,
      world,
      console: strictConsole,
      serializeItem: (item) => itemRecord(item),
    };
    function itemRecord(item) {
      const id = identity(item);
      if (namedStairIds.has(id))
        requireValue(
          requireNamedStairSource(id).item === item,
          'A native named stair is not a true item graph node',
        );
      if (serialized.has(id)) return serialized.get(id);
      requireValue(!serializing.has(item), 'Circular native item graph');
      serializing.add(item);
      try {
        const raw = requireValue(serializeItem(item, itemPorts), 'Native item serialization failed');
        // The native warp codec writes its stable room ID but otherwise retains the live room too.
        if (runtime.types.折跃门 && item instanceof runtime.types.折跃门) delete raw.配置.数据.目标房间;
        const record = sharing.item(item, raw);
        requireValue(record.唯一标识符串 === id, 'Native item serialization changed identity');
        if (namedStairIds.has(id)) {
          const source = requireNamedStairSource(id);
          requireValue(
            record.类名 === 'Object' &&
              record.配置.类型 === '楼梯' &&
              record.配置.x === source.x &&
              record.配置.y === source.y &&
              record.配置.图标 === source.icon &&
              record.配置.能否拾起 === false &&
              record.配置.是否正常物品 === false &&
              record.配置.已装备 === false &&
              record.配置.数据 &&
              Object.getPrototypeOf(record.配置.数据) === Object.prototype &&
              Object.keys(record.配置.数据).length === 0,
            'Native named stair record disagrees with its captured cell',
          );
        }
        serialized.set(id, record);
        return record;
      } finally {
        serializing.delete(item);
      }
    }
    const privateRoots = new Map(),
      privateOwners = new Map(),
      fusionRoots = new Map();
    for (const actor of actors) {
      const fusion =
        actor === local
          ? {
              items: (game.融合区物品 ?? []).filter(Boolean),
              result: game.融合结果 ?? null,
              fusion: {
                items: (game.融合区物品 ?? [null, null, null, null]).map((item) =>
                  item ? identity(item) : null,
                ),
                gold: (game.fusionGoldQuantities ?? [0, 0, 0, 0]).slice(),
              },
            }
          : peekWorldActorFusion(runtime, actor);
      fusionRoots.set(actor, fusion);
      const roots = new Set(
        [
          ...actor.inventory.values(),
          ...actor.activePets,
          ...actor.activeScrolls,
          ...actor.equipment.values(),
          ...(fusion?.items ?? []),
          ...(fusion?.result ? [fusion.result] : []),
        ].filter(Boolean),
      );
      const queue = [...roots];
      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        requireValue(
          !namedStairIds.has(identity(item)),
          'A named stair cannot enter an actor private item graph',
        );
        requireValue(
          !privateOwners.has(item) || privateOwners.get(item) === actor,
          'Two actors share a private item',
        );
        requireValue(
          !getItemOwner(item) || getItemOwner(item) === actor,
          'Private item has another execution owner',
        );
        privateOwners.set(item, actor);
        if (runtime.types.宠物 && item instanceof runtime.types.宠物)
          for (const gear of Object.values(item.自定义数据.get('装备') ?? {}))
            if (gear && !roots.has(gear)) {
              roots.add(gear);
              queue.push(gear);
            }
      }
      privateRoots.set(actor, roots);
    }
    const groundItems = [],
      carriedNpcs = new Set();
    for (let y = 0; y < size; y++) {
      const row = dungeon[y];
      for (let x = 0; x < size; x++) {
        const cell = row?.[x];
        if (!cell || typeof cell !== 'object') throw new TypeError('A complete native square floor is required');
        const item = cell.关联物品;
        if (item) {
          const owner = privateOwners.get(item);
          const id = identity(item);
          if (namedStairIds.has(id)) {
            const fields = Object.getOwnPropertyDescriptors(item),
              cellFields = Object.getOwnPropertyDescriptors(cell),
              mode = classifyStairPlaceholderIdentity(
                id,
                cellFields.类型?.value,
                floorNumber,
                generationMode,
                upstairs,
                downstairs,
              );
            requireValue(
              !namedStairSources.has(id) &&
                (mode === 'cave' ||
                  mode === 'maze' ||
                  (mode === 'custom' &&
                    id === customMapStairIdentity(cellFields.类型?.value, floorNumber, x, y))) &&
                typeof Cell === 'function' &&
                Object.getPrototypeOf(cell) === Cell.prototype &&
                cellFields.x?.value === x &&
                cellFields.y?.value === y &&
                cellFields.关联物品?.value === item &&
                Object.getPrototypeOf(item) === Object.prototype &&
                stairFields.every((key) => Object.hasOwn(fields[key] ?? {}, 'value')) &&
                Symbol.keyFor(fields.唯一标识.value) === id.slice(7, -1) &&
                fields.x.value === x &&
                fields.y.value === y &&
                typeof fields.图标.value === 'string' &&
                typeof fields.显示图标.value === 'string' &&
                fields.类型.value === '楼梯' &&
                fields.能否拾起.value === false &&
                fields.是否正常物品.value === false &&
                fields.已装备.value === false &&
                emptyNativeStairData(fields.自定义数据.value) &&
                typeof fields.使用.value === 'function' &&
                typeof fields.获取名称.value === 'function' &&
                !owner &&
                getItemOwner(item) === undefined &&
                !world.所有计时器.includes(item),
              'A native named stair requires one exact matching floor-mode cell',
            );
            namedStairSources.set(
              id,
              Object.freeze({
                cell,
                item,
                uid: fields.唯一标识.value,
                x,
                y,
                kind: cellFields.类型.value,
                mode,
                icon: fields.图标.value,
                data: fields.自定义数据.value,
                fields: stairFields.map((key) => [key, fields[key].value]),
              }),
            );
          }
          if (owner) {
            // The original typed NPC workflow can retain one exact bag/cell alias.
            // No other private item, embedded gear, second cell or timer is admitted.
            requireValue(
              typeof runtime.types.自定义NPC === 'function' &&
                Object.getPrototypeOf(item) === runtime.types.自定义NPC.prototype &&
                owner.inventory.get(item.唯一标识) === item &&
                dungeon[item.y]?.[item.x] === cell &&
                !carriedNpcs.has(item) &&
                !world.所有计时器.includes(item),
              'A private item also occupies the floor',
            );
            carriedNpcs.add(item);
          }
          groundItems.push(item);
        }
      }
    }
    // Carried torches and deployed private pets may also be in the native timer list. Their state
    // belongs in self/items or players/pets, never in another player's world item graph.
    // Stashed entities retain their native persistence roots, but are not
    // present on this sealed floor. A client decoder must not relink them.
    const sourceMonsters = world.所有怪物;
    const monsters = sourceMonsters.filter((monster) => shouldTickWorldSurvivalMonster(runtime, monster));
    const motion = beginMonsterMotion({
      world,
      dungeon,
      size,
      floor: floorNumber,
      mode: generationMode,
      epoch,
    });
    const timers = world.所有计时器.filter(
      (item) => !privateOwners.has(item) && shouldTickWorldSurvivalSource(runtime, item),
    );
    const projectionWorld = { ...world, 所有怪物: monsters, 所有计时器: timers };
    const timedMonsters = encodeTimedMonsterReferences(timers, monsters);
    const publicItems = new Set([...groundItems, ...timers.filter((timer) => !isChaosRift(timer))]);
    const publicQueue = [...publicItems];
    for (const monster of monsters)
      for (const item of [monster.掉落物, ...(monster.偷到的武器列表 ?? [])]) {
        if (item)
          requireValue(
            !namedStairIds.has(identity(item)),
            'A named stair cannot be an embedded monster item',
          );
        publicQueue.push(item);
      }
    for (let i = 0; i < publicQueue.length; i++) {
      const item = publicQueue[i];
      if (!item) continue;
      identity(item);
      requireValue(
        !privateOwners.has(item) || carriedNpcs.has(item),
        'A public item embeds an actor private item',
      );
      if (!publicItems.has(item)) publicItems.add(item);
      const children = [
        ...(item.自定义数据?.get('库存') ?? []),
        ...Object.values(item.自定义数据?.get('装备') ?? {}),
      ];
      for (const child of children) {
        if (!child) continue;
        requireValue(!namedStairIds.has(identity(child)), 'A named stair cannot be an embedded item record');
        if (!publicItems.has(child)) {
          publicItems.add(child);
          publicQueue.push(child);
        }
      }
    }
    // Retained own status sources form a private graph even after a potion/scroll left inventory.
    // World sources and another actor's sources are deliberately represented by null, not copied.
    for (const actor of actors) {
      const roots = privateRoots.get(actor);
      for (const status of [
        ...actor.statuses,
        ...[...roots].map((item) => actor.petStatuses.get(item)).filter(Boolean),
      ]) {
        const source = status.来源;
        if (
          !(runtime.types.物品 && source instanceof runtime.types.物品) ||
          publicItems.has(source) ||
          (privateOwners.has(source) && privateOwners.get(source) !== actor) ||
          (getItemOwner(source) && getItemOwner(source) !== actor)
        )
          continue;
        identity(source);
        roots.add(source);
        privateOwners.set(source, actor);
      }
    }
    const ports = {
      actor: local,
      world: projectionWorld,
      groundItems,
      omitDetachedTargets: true,
      data: runtime.data,
      types: runtime.types,
      render: runtime.state.render,
      console: strictConsole,
      centipedeIdentity,
      effects: {
        getSerializeItem: () => itemRecord,
        getSerializeCell: () => (cell, items, monsters) => {
          const cached = sharing.unchangedCell(cell, unchangedTerrain);
          if (cached !== undefined) return cached;
          const item = cell.关联物品;
          const id = item && String(item.唯一标识),
            alias = item && namedStairIds.has(id);
          if (alias)
            requireValue(requireNamedStairSource(id).cell === cell, 'Duplicate native named stair cell');
          const record = serializeCell(cell, items, monsters, ports);
          // A legacy/local cave-view flag is not shared exploration authority.
          // Each recipient reconstructs it from their typed display exploration receipt.
          if (record) delete record.已揭示;
          if (alias) {
            const source = requireNamedStairSource(id);
            requireValue(
              record?.类型 === source.kind && record.关联物品图标 === source.icon,
              'Native named stair cell serialization changed its source',
            );
            record.关联物品标识 = id;
          }
          return sharing.cell(cell, record);
        },
        getSerializeMonster: () => (monster, index, all) => {
          const record = requireValue(
            serializeMonster(ports, monster, index, all),
            'Native monster serialization failed',
          );
          // The old save label "玩家" means the local body. It cannot be broadcast as every receiver's body.
          if (record.配置.仇恨目标标识 === '玩家') record.配置.仇恨目标标识 = null;
          motion.monster(monster, index, record);
          return record;
        },
        getRandom: () => () => {
          throw new TypeError('Projection must not advance gameplay randomness');
        },
      },
    };
    const nativeFloor = {
      地牢数组: dungeon,
      房间列表: world.房间列表,
      上锁房间列表: world.上锁房间列表,
      已访问房间: new Set(),
      房间地图: world.房间地图,
      门实例列表: world.门实例列表,
      所有怪物: monsters,
      所有计时器: timers,
      玩家初始位置: { x: 0, y: 0 },
      玩家位置: { x: 0, y: 0 },
      当前天气效果: world.当前天气效果,
      已揭示洞穴格子: new Set(),
      地牢生成方式: world.地牢生成方式,
    };
    const floorData = requireValue(
      serializeFloor(floorNumber, nativeFloor, symbols, ports),
      'Native floor serialization failed',
    );
    requireValue(
      floorData.序列化地牢格子.length === size &&
        floorData.序列化地牢格子.every((row) => row.length === size) &&
        floorData.序列化怪物列表.length === monsters.length &&
        floorData.序列化物品列表.length + timedMonsters.length === timers.length &&
        floorData.序列化地上物品.length === groundItems.length,
      'Native floor serialization omitted an entity or cell',
    );
    delete floorData.玩家位置;
    delete floorData.序列化玩家仆从索引;
    floorData.所有传送门 = (world.所有传送门 ?? [])
      .filter((portal) => publicItems.has(portal))
      .map(itemRecord);
    const sharedFloorData = sharing.floor(floorData);
    const downed = new Map(listWorldActors(runtime).map((entry) => [entry.id, entry.倒地]));
    const isDown = (actor) =>
      downed.get(actor.id) === true ||
      !(actor.attributes.当前生命值 > 0) ||
      (actor === local && game.游戏状态 === '死亡界面');
    const players = actors
      .filter((actor) => isWorldActorPresent(runtime, actor))
      .map((actor) => ({
        id: actor.id,
        名称: actor.id,
        x: actor.position.x,
        y: actor.position.y,
        生命: actor.attributes.当前生命值,
        最大生命: actor.attributes.生命值,
        倒地: isDown(actor),
        pets: listPublicWorldPets(runtime, actor.id),
        light: publicWorldPlayerLight(runtime, actor.id),
      }));
    const self = new Map();
    for (const id of actorIds) {
      const actor = bodies.get(id),
        roots = privateRoots.get(actor),
        fusion = fusionRoots.get(actor);
      const requireItem = (item) => {
        requireValue(roots.has(item), 'Private state reference is unresolved');
        return identity(item);
      };
      const statusRecord = (status) => {
        const source = status.来源 && roots.has(status.来源) ? requireItem(status.来源) : null;
        const armorCharges = encodeArmorCharges(status, requireItem);
        return {
          类型: status.类型,
          颜色: status.颜色,
          图标: status.图标,
          持续时间: status.持续时间,
          剩余回合: status.剩余回合,
          强度: status.强度,
          来源标识符串: source,
          ...(armorCharges === undefined ? {} : { armorCharges }),
        };
      };
      const record = {
        position: { ...actor.position },
        spawnPosition: { ...actor.spawnPosition },
        exploration: capturePlayerExploration(actor, floorNumber, displayExploration),
        attributes: { ...actor.attributes },
        initialAttributes: { ...actor.initialAttributes },
        permanentBuffs: { ...actor.permanentBuffs, 已获得效果: [...actor.permanentBuffs.已获得效果] },
        items: [...roots].map(itemRecord),
        inventory: [...actor.inventory.values()].map(requireItem),
        equipment: [...actor.equipment]
          .filter(([, item]) => item)
          .map(([slot, item]) => ({ slot, id: requireItem(item) })),
        statuses: actor.statuses.map(statusRecord),
        pets: actor.activePets.map(requireItem),
        petStatuses: [...roots]
          .filter((item) => actor.petStatuses.get(item))
          .map((item) => ({ ...statusRecord(actor.petStatuses.get(item)), pet: requireItem(item) })),
        scrolls: [...actor.activeScrolls].map(requireItem),
        summons: actor.summons
          .filter((monster) => shouldTickWorldSurvivalMonster(runtime, monster))
          .map((monster) => {
            const index = monsters.indexOf(monster);
            requireValue(index >= 0, 'A summon is outside the current floor graph');
            return index;
          }),
        fusion: fusion?.fusion ?? emptyFusion(),
        profession: actor.profession,
        inventoryCapacity: actor.inventoryCapacity,
        equipmentCapacity: actor.equipmentCapacity,
        equipmentPage: actor.equipmentPage,
        equipmentPageSize: actor.equipmentPageSize,
        equipmentPageLimit: actor.equipmentPageLimit,
        statistics: {
          totalTurns: actor.totalTurns,
          deathCount: actor.deathCount,
          totalDamageTaken: actor.totalDamageTaken,
          trackingMonsterCount: actor.trackingMonsterCount ?? 0,
          kills: world.已击杀怪物数 ?? 0,
        },
        lastDeath: actor.lastDeath,
        checkpoint: actor.checkpoint,
        downed: isDown(actor),
        teleports: actor.teleportPoints,
        teleport: captureWorldTeleportState(runtime, actor),
      };
      const ending = getWorldEndingView(runtime, actor);
      if (ending !== null) record.ending = ending;
      const pickups = captureActorPickupFeedback(runtime, actor);
      if (pickups !== null) record.pickups = pickups;
      const audio = captureActorAudioFeedback(runtime, actor);
      if (audio !== null) record.audio = audio;
      const detached = cloneHostData(record, { omitUndefined: true, reuseCertifiedSubtrees: true });
      validateNetworkSelfReferences(detached, projectionWorld);
      self.set(id, detached);
    }
    requireValue(
      runtime.state.world === world &&
        world.地牢 === dungeon &&
        runtime.state.game === game &&
        world.当前层数 === floorNumber,
      'World changed during state projection',
    );
    for (const id of namedStairSources.keys()) requireNamedStairSource(id);
    const captured = {
      floor: cloneHostData(
        {
          层数: floorNumber,
          地图数据: sharedFloorData,
          开关: { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 },
        },
        { omitUndefined: true, reuseCertifiedSubtrees: true },
      ),
      players: cloneHostData(players, { omitUndefined: true }),
      self,
      settings: cloneHostData(
        {
          自定义全局设置: game.自定义全局设置,
          自定义游戏设置: game.自定义游戏设置,
          是否是自定义关卡: game.是否是自定义关卡,
          ...(runtime.has?.('融合配方列表') || runtime.data.融合配方列表 !== undefined
            ? { recipeKnowledge: captureWorldRecipeKnowledge(runtime) }
            : {}),
          ...(game.当前游戏种子 === undefined ? {} : { 当前游戏种子: game.当前游戏种子 }),
          ...(game.游戏开始时间 === undefined ? {} : { 游戏开始时间: game.游戏开始时间 }),
          ...(game.联机开局配置 == null ? {} : { gameSetup: game.联机开局配置 }),
          ...(game.联机自制地图 == null ? {} : { customMap: game.联机自制地图 }),
        },
        { omitUndefined: true },
      ),
    };
    // Only a completed native source/reference capture updates the immutable wire baseline.
    // HostProtocol still validates the full message schema before publishing this result.
    visualEffects.validate(captured.floor);
    motion.commit(captured.floor, () => {
      requireValue(
        !runtime.disposed &&
          runtime.state === state &&
          !state.network?.联机模式 &&
          state.world === world &&
          state.game === game &&
          runtime.players === directory &&
          runtime.types === types &&
          runtime.data === runtimeData &&
          runtimeData.单元格类型 === cellTypes &&
          world.地牢 === dungeon &&
          world.地牢大小 === size &&
          world.当前层数 === floorNumber &&
          world.地牢生成方式 === generationMode &&
          getWorldFloorEpoch(runtime) === epoch &&
          visualEffects.current() &&
          world.所有怪物 === sourceMonsters,
        'World changed during state projection',
      );
      let index = 0;
      for (const monster of sourceMonsters)
        if (shouldTickWorldSurvivalMonster(runtime, monster))
          requireValue(monsters[index++] === monster, 'Native monster sources changed during projection');
      requireValue(index === monsters.length, 'Native monster sources changed during projection');
      for (const id of namedStairSources.keys()) requireNamedStairSource(id);
      return true;
    });
    visualEffects.commit(captured.floor);
    sharing.commit();
    explorationMemory.set(dungeon, {
      floor: floorNumber,
      mode: generationMode,
      ...displayExploration,
      personal: personalExploration,
    });
    return captured;
  };
}
