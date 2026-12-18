import { getLocalActorScope, getLocalActor } from './actor-directory.js';
import { victimAtCell } from '../features/world/effect-victim.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { placePlayerItemNearActorForRuntime } from './player-item-placement.js';
import { enqueueBombExplosion } from '../ui/items/bomb-effects.js';
import { recordWorldExplosionEffect } from './world-visual-events.js';
import { isWorldActor, itemDomainsFor, playerBodies, statusTypeFor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { getWorldActorProjectileContext, withWorldActorProjectileSource } from './world-actor-projectiles.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createInventoryBombWorldEffects } from './world-actor-fire-effects.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { activateWorldActorFireAltar } from './world-actor-altars.js';
import { detonateSmokeNetworkForProjectile } from './smoke-detonation.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import {
  nativeInventoryBombKind,
  isWorldBombBusy,
  useActorInventoryBomb,
  useActorGamblerBomb,
  withInventoryBombExecution,
  withWorldBombExecution,
} from './world-actor-bombs.js';

const adapters = new WeakMap();
const projectileAdapters = new WeakMap();
const environmentalLives = new WeakMap();
const gamblerUseScopes = new WeakMap();
const meteorScopes = new WeakMap();

function environmentalLife(runtime) {
  if (!environmentalLives.has(runtime)) {
    const life = { active: true };
    environmentalLives.set(runtime, life);
    runtime.onDispose?.(() => {
      life.active = false;
    });
  }
  return environmentalLives.get(runtime);
}

function captureEnvironmentalSource(runtime, bomb, kind, dungeon, size) {
  const prototype = runtime.types[kind].prototype,
    data = bomb.自定义数据,
    x = bomb.x,
    y = bomb.y;
  if (
    getItemOwner(bomb) ||
    bomb.能否拾起 !== false ||
    bomb.唯一标识 == null ||
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    data.get !== Map.prototype.get ||
    data.has !== Map.prototype.has ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    !Array.isArray(dungeon) ||
    dungeon.length !== size ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= size ||
    y >= size ||
    !Number.isFinite(bomb.爆炸范围) ||
    bomb.爆炸范围 < 0 ||
    bomb.爆炸范围 > size * 2 ||
    !Number.isFinite(data.get('伤害')) ||
    data.get('伤害') < 0 ||
    playerBodies(runtime).some((body) => body.inventory.get(bomb.唯一标识) === bomb)
  )
    return null;
  const row = dungeon[y],
    cell = row?.[x];
  if (!Array.isArray(row) || row.length !== size || cell?.关联物品 !== bomb) return null;
  const methods = new Map();
  for (const name of [
    '触发爆炸',
    '计算爆炸范围',
    '检查路径可行性',
    '显示爆炸效果',
    '处理爆炸效果',
    '移除自身',
  ]) {
    const method = prototype[name];
    if (typeof method !== 'function' || bomb[name] !== method) return null;
    methods.set(name, method);
  }
  return {
    bomb,
    kind,
    prototype,
    Bomb: runtime.types.炸弹,
    Item: runtime.types.物品,
    Type: runtime.types[kind],
    id: bomb.唯一标识,
    data,
    values: new Map(Map.prototype.entries.call(data)),
    enhanced: bomb.强化,
    x,
    y,
    row,
    cell,
    methods,
  };
}

function environmentalSourceCurrent(runtime, snapshot, dungeon, started) {
  const { bomb, data, values, row, cell, x, y, methods } = snapshot;
  const occupant = cell.关联物品;
  if (started && occupant == null) snapshot.removed = true;
  return (
    runtime.types.物品 === snapshot.Item &&
    runtime.types.炸弹 === snapshot.Bomb &&
    runtime.types[snapshot.kind] === snapshot.Type &&
    Object.getPrototypeOf(bomb) === snapshot.prototype &&
    nativeInventoryBombKind(runtime, bomb) === snapshot.kind &&
    [...methods].every(([name, method]) => bomb[name] === method && snapshot.prototype[name] === method) &&
    !getItemOwner(bomb) &&
    bomb.唯一标识 === snapshot.id &&
    bomb.自定义数据 === data &&
    Object.getPrototypeOf(data) === Map.prototype &&
    data.get === Map.prototype.get &&
    data.has === Map.prototype.has &&
    data.size === values.size &&
    [...values].every(([key, value]) => data.has(key) && Object.is(data.get(key), value)) &&
    bomb.强化 === snapshot.enhanced &&
    bomb.能否拾起 === false &&
    bomb.x === x &&
    bomb.y === y &&
    dungeon[y] === row &&
    row[x] === cell &&
    // A native chain may put new flames into an already-cleared source cell.
    (occupant === bomb || (started && snapshot.removed === true))
  );
}

function triggerBombFromOrigin(runtime, actor, bomb, parent = null) {
  return withWorldBombExecution(runtime, () => {
    parent?.check();
    const state = runtime.state,
      world = state.world,
      dungeon = world.地牢,
      size = world.地牢大小,
      floor = world.当前层数,
      floors = world.所有地牢层,
      floorState = floors?.get(floor),
      statuses = world.怪物状态表,
      directory = runtime.players,
      actorId = actor.id,
      local = actor === getLocalActor(runtime),
      domains = local ? parent?.domains : itemDomainsFor(runtime, actor),
      weapon = domains?.weapon,
      roots = ['inventory', 'equipment', 'attributes', 'position', 'statuses', 'petStatuses'].map((name) => [
        name,
        actor[name],
      ]);
    const kind = nativeInventoryBombKind(runtime, bomb);
    if (!kind) return false;
    return withInventoryBombExecution(runtime, bomb, () => {
      const bound = getWorldActorProjectileContext(runtime, bomb);
      if (bound) {
        if (!bound.current()) return;
        return Reflect.apply(bomb.触发爆炸, bomb, []);
      }
      let source = captureEnvironmentalSource(runtime, bomb, kind, dungeon, size);
      if (!source) return false;
      const life = environmentalLife(runtime);
      let stale = false,
        started = false;
      const rootsCurrent = () =>
        life.active &&
        !runtime.state.network?.联机模式 &&
        runtime.players === directory &&
        actor.id === actorId &&
        directory.has(actorId) &&
        directory.require(actorId) === actor &&
        (local
          ? getLocalActor(runtime) === actor
          : isWorldActor(runtime, actor) && itemDomainsFor(runtime, actor) === domains) &&
        domains?.weapon === weapon &&
        runtime.state === state &&
        runtime.state.world === world &&
        world.地牢 === dungeon &&
        dungeon.length === size &&
        world.地牢大小 === size &&
        world.当前层数 === floor &&
        world.所有地牢层 === floors &&
        floors?.get(floor) === floorState &&
        world.怪物状态表 === statuses &&
        roots.every(([name, root]) => actor[name] === root) &&
        (!parent || parent.current());
      const current = () => {
        if (stale) return false;
        const valid =
          rootsCurrent() &&
          (!source || environmentalSourceCurrent(runtime, source, dungeon, started)) &&
          rootsCurrent();
        if (!valid) stale = true;
        return valid;
      };
      const context = createInventoryBombWorldEffects(runtime, actor, {
        current,
        ...(local ? { localDomains: domains } : {}),
      });
      const check = () => {
        if (!current()) throw new TypeError('Environmental bomb source or world lifetime changed');
        context.check();
      };
      const detonate = source.methods.get('触发爆炸');
      try {
        return withWorldActorProjectileSource(runtime, bomb, context, check, () => {
          check();
          started = true;
          return Reflect.apply(detonate, bomb, []);
        });
      } finally {
        try {
          current();
        } finally {
          // Generated effects retain actor/world lifetime, not this temporary source.
          source = null;
        }
      }
    });
  });
}

/** A real weapon may supply an origin for an unbound live ground bomb, never an inventory use. */
export function triggerWorldActorEnvironmentalBomb(runtime, actor, bomb) {
  if (
    !environmentalLife(runtime).active ||
    runtime.state.network?.联机模式 ||
    isWorldBombBusy(runtime) ||
    !isWorldActor(runtime, actor)
  )
    return false;
  return triggerBombFromOrigin(runtime, actor, bomb);
}

function createPorts(runtime, projectile = null, meteor = null) {
  const actor = meteor?.actor ?? projectile?.actor ?? getLocalActor(runtime);
  const check = () => {
    projectile?.check();
    meteor?.check();
  };
  const physicalBodies = () =>
    playerBodies(runtime).filter(
      (body) => isWorldActorPresent(runtime, body) && body.attributes.当前生命值 > 0,
    );
  const assertActor = (selectedActor) => {
    check();
    if (selectedActor !== actor) throw new TypeError('Bomb effects are only assembled for the local actor');
  };
  // A blast also burns and cracks the gear of another player's body caught in it
  // (application/world-actors.js); its panels and notices are that player's own client's.
  const other = (selectedActor) => isWorldActor(runtime, selectedActor);
  const assertVictim = (selectedActor) => {
    check();
    if (selectedActor !== getLocalActor(runtime) && !other(selectedActor)) assertActor(selectedActor);
  };
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['dungeonSize', '地牢大小'],
    ['timers', '所有计时器'],
    ['floor', '当前层数'],
    ['weather', '当前天气效果'],
  ])
    Object.defineProperty(world, name, {
      get: () => (check(), runtime.state.world[key]),
      set: (value) => {
        check();
        runtime.state.world[key] = value;
      },
    });

  const cellTypes = {};
  for (const [name, key] of [
    ['room', '房间'],
    ['corridor', '走廊'],
    ['door', '门'],
    ['lockedDoor', '上锁的门'],
    ['item', '物品'],
  ])
    Object.defineProperty(cellTypes, name, { get: () => runtime.data.单元格类型[key] });
  const environments = {};
  for (const [name, key] of [
    ['water', '水'],
    ['bloodWater', '血水'],
  ])
    Object.defineProperty(environments, name, { get: () => runtime.data.环境类型[key] });
  const data = {};
  Object.defineProperties(data, {
    cellTypes: { value: cellTypes },
    environments: { value: environments },
    glassMaterial: { get: () => runtime.data.材质.玻璃 },
    fireColor: {
      get: () => runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.火焰],
    },
    fireIcon: { get: () => runtime.state.render.图标映射.火焰 },
  });

  const types = {};
  for (const [name, key] of [
    ['runeCircle', '符文圈'],
    ['challengeMonument', '挑战石碑'],
    ['magicCrystal', '魔法水晶'],
    ['portal', '传送门'],
    ['warpGate', '折跃门'],
    ['temporaryWallTimer', '临时墙壁计时器'],
    ['sign', '告示牌'],
    ['textBox', '文本展示框'],
    ['checkpoint', '存档点'],
    ['conveyor', '传送带'],
    ['switchPulse', '开关脉冲器'],
    ['trophy', '奖杯物品'],
    ['spawnCage', '刷怪笼'],
    ['redBlueSwitch', '红蓝开关'],
    ['greenPurpleSwitch', '绿紫开关'],
    ['smoke', '烟雾'],
    ['smokeBomb', '烟雾弹'],
    ['altar', '祭坛类'],
    ['jar', '罐子'],
    ['bomb', '炸弹'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });

  const effects = {
    check,
    assertActor,
    useInventoryBomb(selectedActor, bomb) {
      if (
        projectile ||
        !(runtime.players instanceof ActorDirectory) ||
        !nativeInventoryBombKind(runtime, bomb)
      )
        return;
      return useActorInventoryBomb(runtime, selectedActor, bomb).used;
    },
    isPlacementCurrent: (item, x, y) => runtime.state.world.地牢[y]?.[x]?.关联物品 === item,
    placeNearActor(selectedActor, item, canBePickedUp) {
      assertActor(selectedActor);
      return placePlayerItemNearActorForRuntime(runtime, selectedActor, item, canBePickedUp);
    },
    notify: (...args) => {
      if (!projectile) return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    addLog: (...args) => {
      if (!projectile) return runtime.rules.notifications.添加日志.call(void 0, ...args);
    },
    getMovementDirection: (...args) => runtime.rules.pathfinding.获取移动方向.call(void 0, ...args),
    planCellEffect: (...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args),
    igniteSmokeNetwork: (smoke) =>
      projectile
        ? detonateSmokeNetworkForProjectile(runtime, smoke, projectile)
        : runtime.rules.input.引爆烟雾网络.call(void 0, smoke, actor),
    getVictimAtCell: (x, y) => victimAtCell(getLocalActorScope(runtime).actors, x, y),
    damagePlayer: (victim, damage, source) =>
      runtime.rules.combat.伤害玩家.call(void 0, damage, source, victim),
    activateAltar(selectedActor, altar) {
      assertActor(selectedActor);
      if (runtime.players?.localIsObserver === true) {
        // An ongoing physical blast does not acquire a retired caster's reward authority.
        if (
          !isWorldActor(runtime, selectedActor) ||
          !isWorldActorPresent(runtime, selectedActor) ||
          !(selectedActor.attributes.当前生命值 > 0)
        )
          return false;
        return activateWorldActorFireAltar(runtime, selectedActor, altar);
      }
      if (projectile && selectedActor !== getLocalActor(runtime))
        return activateWorldActorFireAltar(runtime, selectedActor, altar);
      const method = altar?.激活;
      if (typeof method !== 'function') return false;
      return Reflect.apply(method, altar, [selectedActor]);
    },
    supportsPlayerEffects: (selectedActor) =>
      selectedActor === getLocalActor(runtime) || other(selectedActor),
    addPlayerFireStatus(selectedActor, intensity, duration) {
      assertVictim(selectedActor);
      const Status = projectile
        ? projectile.createStatusType(
            selectedActor,
            itemDomainsFor(runtime, selectedActor)?.weapon.status ?? getLocalStatusEffectPorts(runtime),
          )
        : statusTypeFor(runtime, selectedActor);
      new Status('火焰', data.fireColor, data.fireIcon, duration, null, null, selectedActor, intensity);
    },
    addMonsterFireStatus(monster, intensity, duration) {
      if (projectile) {
        const Status = projectile.createStatusType();
        return new Status('火焰', data.fireColor, '火', duration, null, null, monster, intensity);
      }
      new runtime.types.状态效果('火焰', data.fireColor, '火', duration, null, null, monster, intensity);
    },
    getActiveEquipment(selectedActor) {
      assertVictim(selectedActor);
      return getActiveEquipment(selectedActor);
    },
    notifyEquipmentDamage(selectedActor, equipment) {
      assertVictim(selectedActor);
      if (other(selectedActor)) return;
      runtime.rules.notifications.显示通知.call(void 0, `${equipment.获取名称()} 因爆炸而破损！`, '警告');
    },
    destroyEquipment(selectedActor, id) {
      assertVictim(selectedActor);
      if (other(selectedActor))
        return runActorInventoryOperation(runtime, selectedActor, 'destroyItem', id, true);
      runtime.rules.inventory.处理销毁物品.call(void 0, id, true);
    },
    updateEquipmentDisplay(selectedActor) {
      assertVictim(selectedActor);
      if (other(selectedActor)) return;
      runtime.rules.equipment.更新装备显示.call(void 0);
    },
    random: () => runtime.state.game.prng.call(void 0),
    createFlame: (configuration) =>
      projectile ? projectile.createFire(configuration) : new runtime.types.火焰物品(configuration),
    placeItem: (...args) => runtime.rules.placement.放置物品到单元格.call(void 0, ...args),
    render: () => runtime.rules.renderer.绘制.call(void 0),
  };
  if (runtime.players?.localIsObserver === true || projectile)
    Object.assign(effects, {
      getVictimsAtCell: (x, y) =>
        physicalBodies().filter((body) => body.position.x === x && body.position.y === y),
      getPetOwners: physicalBodies,
      canDamagePet: (owner, pet) => isWorldActorPetPresent(runtime, owner, pet),
    });
  if (projectile)
    Object.assign(effects, {
      canDamageMonster: (monster) => isWorldWeaponTarget(runtime, monster),
      damageMonster: (monster, amount, source) => projectile.damage(monster, amount, source),
      triggerBomb(bomb) {
        return triggerBombFromOrigin(runtime, projectile.actor, bomb, projectile);
      },
    });

  const view = {
    enqueueExplosion: (blastCells, radius) => {
      if (runtime.headless === true) {
        // Preserve the original in-place distance order, but no headless DOM queue may accumulate.
        blastCells.sort((a, b) => a.距离 - b.距离);
        recordWorldExplosionEffect(runtime, blastCells, radius);
        return;
      }
      recordWorldExplosionEffect(runtime, blastCells, radius);
      return enqueueBombExplosion(runtime.state.ui, blastCells, radius);
    },
  };
  return { actor, world, data, types, effects, view };
}

export function getLocalItemBombPorts(runtime) {
  const scope = gamblerUseScopes.get(runtime);
  if (scope) {
    scope.projectile.check();
    // Native 使用 has one legacy ports read. Reentrant uses must not borrow the payer,
    // or recover an observer adapter while this exact source is being armed.
    if (scope.claimed) throw new TypeError('Nested gambler bomb use refused');
    scope.claimed = true;
    return scope.ports;
  }
  if (!adapters.has(runtime)) adapters.set(runtime, createPorts(runtime));
  return adapters.get(runtime);
}

/** The native false-use branch keeps its RNG/countdown, but receives the actual paying body. */
export function armWorldGamblerBomb(runtime, actor, bomb, x, y, check) {
  if (gamblerUseScopes.has(runtime)) return false;
  return useActorGamblerBomb(runtime, actor, bomb, x, y, check, (projectile, use) => {
    const base = createPorts(runtime, projectile);
    const scope = {
      projectile,
      claimed: false,
      ports: {
        ...base,
        effects: {
          ...base.effects,
          notify(message, level) {
            projectile.check();
            runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
            projectile.check();
          },
        },
      },
    };
    gamblerUseScopes.set(runtime, scope);
    try {
      const result = Reflect.apply(use, bomb, [false, x, y]);
      if (!scope.claimed) throw new TypeError('Gambler bomb bypassed native ports');
      return result;
    } finally {
      if (gamblerUseScopes.get(runtime) === scope) gamblerUseScopes.delete(runtime);
    }
  });
}

/** Every native helper of an owned projectile shares the same immutable execution lifetime. */
export function withItemBombPorts(runtime, bomb, operation) {
  return withInventoryBombExecution(runtime, bomb, () => {
    const meteor = meteorScopes.get(bomb);
    if (meteor) {
      if (meteor.runtime !== runtime) throw new TypeError('Meteor belongs to a different native runtime');
      meteor.check();
      return operation(meteor.ports);
    }
    const projectile = getWorldActorProjectileContext(runtime, bomb);
    if (!projectile) return operation(getLocalItemBombPorts(runtime));
    if (!projectile.current()) return;
    if (!projectileAdapters.has(projectile))
      projectileAdapters.set(projectile, createPorts(runtime, projectile));
    return withMultiplayerPresentationBatch(runtime, () => operation(projectileAdapters.get(projectile)));
  });
}

/** A previously qualified living boss area may execute its original temporary bomb.
 * The lease exposes physical effects only; no inventory/projectile owner is invented.
 */
export function triggerThroneMeteorBomb(runtime, actor, bomb, lease) {
  lease.assert();
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    Type = runtime.types.炸弹,
    data = bomb.自定义数据,
    x = bomb.x,
    y = bomb.y;
  if (
    runtime.players?.localIsObserver !== true ||
    meteorScopes.has(bomb) ||
    Object.getPrototypeOf(bomb) !== Type?.prototype ||
    bomb.能否拾起 !== false ||
    getItemOwner(bomb) ||
    !(data instanceof Map) ||
    data.get('来源') !== 'boss' ||
    bomb.爆炸范围 !== 2 ||
    !Number.isFinite(data.get('伤害')) ||
    data.get('伤害') < 0 ||
    getWorldActorProjectileContext(runtime, bomb) ||
    world.地牢[y]?.[x]?.关联物品 === bomb
  )
    throw new TypeError('Invalid original temporary throne meteor');
  const methods = [
    '触发爆炸',
    '计算爆炸范围',
    '检查路径可行性',
    '显示爆炸效果',
    '处理爆炸效果',
    '移除自身',
  ].map((name) => [name, Type.prototype[name]]);
  const check = () => {
    lease.assert();
    if (
      runtime.disposed ||
      runtime.state !== state ||
      state.world !== world ||
      world.地牢 !== dungeon ||
      world.当前层数 !== floor ||
      runtime.types.炸弹 !== Type ||
      Object.getPrototypeOf(bomb) !== Type.prototype ||
      bomb.自定义数据 !== data ||
      bomb.x !== x ||
      bomb.y !== y ||
      getItemOwner(bomb) ||
      methods.some(([name, method]) => bomb[name] !== method)
    )
      throw new TypeError('Throne meteor source or floor changed');
  };
  check();
  const meteor = { runtime, actor, check };
  meteor.ports = createPorts(runtime, null, meteor);
  meteorScopes.set(bomb, meteor);
  try {
    return withWorldBombExecution(runtime, () =>
      withMultiplayerPresentationBatch(runtime, () => bomb.触发爆炸()),
    );
  } finally {
    meteorScopes.delete(bomb);
  }
}
