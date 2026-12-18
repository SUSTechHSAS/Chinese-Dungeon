import { playerBodies } from './actor-rules.js';
import { isWorldWeaponTarget } from './world-actor-targeting.js';
import { retireActorStatusEffect } from '../features/player/actor-status-effect.js';
import { retireMonsterWork } from './monster-work-lifetime.js';
import { runtimeDateNow } from './runtime-clock.js';
import { isWorldActorPresent } from './world-actor-presence.js';

/** Native creatures stay native. A giant/centipede footprint is one transformation or teleport,
 * never a head plus orphaned cells. All writes are to the operation's captured world. */
export function createChargedWandMonsterEffects(runtime, lifetime, check = lifetime.check) {
  const { world, dungeon, statuses, animations, size, roomMap } = lifetime;
  const cellTypes = runtime.data.单元格类型;
  const instance = (entity, name) =>
    typeof runtime.types[name] === 'function' && entity instanceof runtime.types[name];
  const resolveTarget = (entity) => {
    check();
    return (instance(entity, '巨人部位') || instance(entity, '蜈蚣部位')) && entity.主体
      ? entity.主体
      : entity;
  };
  const members = (root) =>
    [
      root,
      ...(instance(root, '巨人怪物')
        ? (root.部位列表 ?? [])
        : instance(root, '蜈蚣怪物')
          ? (root.身体部位 ?? [])
          : []),
    ].filter(Boolean);
  const point = (x, y) =>
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < size &&
    y < size &&
    Boolean(dungeon[y]?.[x]);
  const canTarget = (target) => {
    check();
    return (
      point(target?.x, target?.y) &&
      dungeon[target.y][target.x].关联怪物 === target &&
      isWorldWeaponTarget(runtime, target)
    );
  };
  const call = (entity, name, ...args) => {
    check();
    const method = entity[name];
    check();
    const result = Reflect.apply(method, entity, args);
    check();
    return result;
  };
  const destinations = (root, x, y) =>
    members(root).map((entity) => ({ entity, x: x + entity.x - root.x, y: y + entity.y - root.y }));
  const canMove = (root, x, y) => {
    if (!canTarget(root)) return false;
    const own = new Set(members(root));
    for (const target of destinations(root, x, y)) {
      if (!point(target.x, target.y)) return false;
      const cell = dungeon[target.y][target.x];
      if (
        playerBodies(runtime).some(
          (body) =>
            isWorldActorPresent(runtime, body) &&
            body.position.x === target.x &&
            body.position.y === target.y,
        ) ||
        [cellTypes.墙壁, cellTypes.上锁的门].includes(cell.背景类型) ||
        (cell.关联怪物 && !own.has(cell.关联怪物)) ||
        cell.关联物品?.阻碍怪物
      )
        return false;
      // Overlap within a moving native footprint is legal; an empty destination still uses
      // native placement admission (stairs, doors and fixtures are not invented here).
      if (!own.has(cell.关联怪物)) {
        const available = runtime.rules.placement.位置是否可用(target.x, target.y, false);
        check();
        if (!available) return false;
      }
    }
    return true;
  };
  const snapshots = (entities) =>
    entities.map((entity) => {
      const cell = dungeon[entity.y]?.[entity.x];
      return { entity, x: entity.x, y: entity.y, cell, type: cell?.类型, occupant: cell?.关联怪物 };
    });
  const restore = (root, entities) => {
    if (instance(root, '巨人怪物')) call(root, '恢复背景类型');
    else for (const entity of entities) call(entity, '恢复背景类型');
  };
  const move = (root, x, y, animate = false) => {
    if (!canMove(root, x, y) || (x === root.x && y === root.y)) return false;
    const entities = members(root),
      before = snapshots(entities),
      next = destinations(root, x, y);
    const dx = x - root.x,
      dy = y - root.y;
    restore(root, entities);
    if (instance(root, '巨人怪物')) call(root, '保存新位置类型', x, y);
    else for (const target of next) call(target.entity, '保存新位置类型', target.x, target.y);
    check();
    for (const target of next) {
      const { entity } = target;
      entity.x = target.x;
      entity.y = target.y;
      entity.房间ID = roomMap?.[target.y]?.[target.x] ?? entity.房间ID;
      if (Number.isFinite(entity.前置X)) entity.前置X += dx;
      if (Number.isFinite(entity.前置Y)) entity.前置Y += dy;
      entity.目标路径 = [];
      entity.通向目标路径 = [];
      dungeon[target.y][target.x].类型 = cellTypes.怪物;
      dungeon[target.y][target.x].关联怪物 = entity;
      animations.delete(entity);
    }
    if (animate) {
      call(root, '处理地形效果');
      if (canTarget(root)) {
        const now = runtimeDateNow(runtime);
        check();
        for (const old of before)
          if (old.entity.当前生命值 > 0 && dungeon[old.entity.y]?.[old.entity.x]?.关联怪物 === old.entity) {
            animations.set(old.entity, {
              旧逻辑X: old.x,
              旧逻辑Y: old.y,
              目标逻辑X: old.entity.x,
              目标逻辑Y: old.entity.y,
              视觉X: old.x,
              视觉Y: old.y,
              动画开始时间: now,
              正在动画: true,
            });
          }
      }
    }
    return true;
  };
  const replace = (old, replacement) => {
    if (!canTarget(old)) return false;
    const entities = members(old),
      own = new Set(entities),
      before = snapshots(entities);
    let committed = false;
    try {
      restore(old, entities);
      // Constructor health already reflects the native floor scaling; its explicit current
      // health cap (23) and default drops are left untouched.
      call(replacement, '保存新位置类型', old.x, old.y);
      const result = runtime.rules.placement.放置怪物到单元格(replacement, old.x, old.y);
      check();
      if (result !== true || dungeon[old.y]?.[old.x]?.关联怪物 !== replacement) return false;
      committed = true;
      world.所有怪物 = world.所有怪物.filter((entry) => !own.has(entry));
      for (const entity of entities) {
        retireMonsterWork(runtime, entity);
        retireActorStatusEffect(statuses.get(entity));
        statuses.delete(entity);
        animations.delete(entity);
        entity.目标路径 = [];
        entity.通向目标路径 = [];
        entity.目标 = null;
        entity.仇恨 = null;
        entity.当前生命值 = 0;
        entity.血条元素?.remove();
        entity.血条元素 = null;
        check();
      }
      // Do not run death/split callbacks: transformation awards no death drops or kill energy.
      if (instance(old, '蜈蚣怪物')) {
        old.身体部位 = [];
        old.长度 = 0;
      }
      return true;
    } finally {
      if (!committed) {
        for (const oldCell of before)
          if (
            oldCell.cell &&
            (oldCell.cell.关联怪物 == null ||
              oldCell.cell.关联怪物 === replacement ||
              own.has(oldCell.cell.关联怪物))
          ) {
            oldCell.cell.类型 = oldCell.type;
            oldCell.cell.关联怪物 = oldCell.occupant;
          }
        if (runtime.state.world === world && world.地牢 === dungeon && world.怪物状态表 === statuses)
          world.所有怪物 = world.所有怪物.filter((entry) => entry !== replacement);
        replacement.血条元素?.remove();
        replacement.血条元素 = null;
      }
    }
  };
  return {
    resolveTarget,
    canTarget,
    canMove,
    move,
    replace,
    damage(target, amount, source) {
      if (!canTarget(target)) return;
      lifetime.damage(target, amount, source, check);
      check();
    },
    knockback(target, dx, dy) {
      if (!canTarget(target)) return false;
      const name = instance(target, '巨人怪物') ? '计算巨人最大甩飞位置' : '计算最大甩飞位置';
      const destination = call(target, name, target.x, target.y, dx, dy, 1);
      return move(target, destination.x, destination.y, true);
    },
  };
}
