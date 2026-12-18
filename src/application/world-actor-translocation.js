import { getItemOwner } from '../features/items/ownership.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { getSkeletonMinion } from './world-actor-minions.js';
import { getWorldTrackingWind } from './world-actor-tracking-wind.js';
import { getChargedWandPlant } from './world-actor-charged-plants.js';
import { getNativeSeedPlant } from './world-actor-seed-plants.js';
import { createWorldEntityRelocation } from './world-entity-relocation.js';
import { getWorldActorPet } from './world-actor-pets.js';
import { worldScrollMonsterPosition } from './world-actor-scroll-position.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { getItemPlacementPorts } from './item-placement.js';
import { isPositionAvailable } from '../features/world/item-placement.js';

const managedRecord = (runtime, target) =>
  getSkeletonMinion(runtime, target) ??
  getWorldTrackingWind(runtime, target) ??
  getChargedWandPlant(runtime, target) ??
  getNativeSeedPlant(runtime, target) ??
  getWorldActorPet(runtime, target);

function isType(runtime, target, name) {
  return typeof runtime.types[name] === 'function' && target instanceof runtime.types[name];
}

/** Pets are non-cell occupants in their actual owner's deployed roster. Summons remain shared
 * world occupants with independent owner lifetimes; casting a swap never transfers ownership.
 */
function selectTarget(runtime, actor, x, y, check) {
  const world = runtime.state.world,
    dungeon = world.地牢,
    pets = actor.activePets;
  const row = dungeon[y],
    cell = row?.[x];
  const target =
    cell?.关联怪物 ||
    cell?.关联物品 ||
    pets.find((pet) => isWorldActorPetPresent(runtime, actor, pet) && pet.x === x && pet.y === y);
  check();
  if (!cell || !target || target.类型 === '楼梯') return null;
  if (['巨人怪物', '巨人部位', '蜈蚣怪物', '蜈蚣部位'].some((name) => isType(runtime, target, name)))
    return null;
  const pet = isType(runtime, target, '宠物'),
    monster = isType(runtime, target, '怪物');
  if (!pet && !monster && !isType(runtime, target, '物品')) return null;
  const record = managedRecord(runtime, target),
    owner = getItemOwner(target);
  if (owner && (!pet || owner !== actor)) return null;
  if (!record && ['骷髅仆从', '追踪风弹弹头', '魔力远射植物'].some((name) => isType(runtime, target, name)))
    return null;
  const id = target.唯一标识,
    data = target.自定义数据,
    floor = world.当前层数;
  const kind = pet ? 'pet' : monster ? 'monster' : 'item';
  const stable = () => {
    check();
    const valid =
      runtime.state.world === world &&
      world.地牢 === dungeon &&
      world.当前层数 === floor &&
      dungeon[y] === row &&
      row[x] === cell &&
      getItemOwner(target) === owner &&
      target.唯一标识 === id &&
      target.自定义数据 === data &&
      (!record || (managedRecord(runtime, target) === record && record.current())) &&
      (!pet ||
        (actor.activePets === pets &&
          pets.includes(target) &&
          target.是否已放置 === true &&
          target.层数 === floor &&
          actor.inventory.get(id) !== target &&
          !runtime.players.list().some((body) => body !== actor && body.activePets.includes(target))));
    check();
    return valid;
  };
  const selected = () => {
    const valid =
      stable() &&
      target.x === x &&
      target.y === y &&
      (kind === 'pet'
        ? pets.includes(target)
        : cell[kind === 'monster' ? '关联怪物' : '关联物品'] === target);
    return stable() && valid;
  };
  const relocation = pet
    ? createWorldEntityRelocation(runtime, target, {
        kind,
        current: stable,
        present: stable,
      })
    : null;
  if (!selected()) return null;
  return { target, kind, record, cell, stable, selected, relocation };
}

function destinationAvailable(runtime, actor, selection, from, check) {
  const { target, kind, record } = selection;
  const row = runtime.state.world.地牢[from.y],
    cell = row?.[from.x];
  if (!cell || (kind === 'monster' ? cell.关联怪物 : kind === 'item' && cell.关联物品)) return false;
  if (
    runtime.players
      .list()
      .some(
        (body) =>
          isWorldActorPresent(runtime, body) &&
          ((body !== actor && body.position.x === from.x && body.position.y === from.y) ||
            body.activePets.some(
              (pet) =>
                pet !== target &&
                isWorldActorPetPresent(runtime, body, pet) &&
                pet.x === from.x &&
                pet.y === from.y,
            )),
      )
  )
    return false;
  const valid =
    record && kind === 'monster'
      ? (record.canRelocate ?? record.isValid)(from.x, from.y)
      : kind === 'monster'
        ? worldScrollMonsterPosition(runtime, actor, target, from.x, from.y, check)
        : isPositionAvailable(
            actor,
            {
              ...getItemPlacementPorts(runtime),
              isPhysicalPet: (pet) => pet !== target && isWorldActorPetPresent(runtime, actor, pet),
            },
            from.x,
            from.y,
            false,
          );
  check();
  return (
    valid === true &&
    selection.selected() &&
    runtime.state.world.地牢[from.y] === row &&
    row[from.x] === cell &&
    !(kind === 'monster' ? cell.关联怪物 : kind === 'item' && cell.关联物品)
  );
}

function relocateTarget(runtime, selection, from, check) {
  const { target, kind, record, relocation, cell } = selection;
  if (!selection.stable()) return false;
  const expired = new Error('Translocation target identity changed');
  const guard = () => {
    check();
    if (!selection.stable()) throw expired;
  };
  try {
    if (record || relocation) {
      return record ? record.relocate(from.x, from.y, guard) : relocation.move(from.x, from.y, guard);
    }
    const dungeon = runtime.state.world.地牢,
      row = dungeon[from.y],
      source = row[from.x];
    const key = kind === 'monster' ? '关联怪物' : '关联物品';
    const expected = { x: target.x, y: target.y, occupant: source[key] };
    const current = () => {
      guard();
      if (
        dungeon[from.y] !== row ||
        row[from.x] !== source ||
        target.x !== expected.x ||
        target.y !== expected.y ||
        source[key] !== expected.occupant
      )
        throw expired;
      guard();
    };
    const read = (receiver, field) => {
      current();
      const value = receiver[field];
      current();
      return value;
    };
    const write = (receiver, field, value) => {
      current();
      receiver[field] = value;
      if (receiver === target && (field === 'x' || field === 'y')) expected[field] = value;
      if (receiver === source && field === key) expected.occupant = value;
      current();
      if (read(receiver, field) !== value) throw expired;
    };
    const call = (name, ...args) => {
      const method = read(target, name);
      Reflect.apply(method, target, args);
      current();
    };
    current();
    if (expected.occupant) return false;
    if (kind === 'monster') {
      call('恢复背景类型');
      call('保存新位置类型', from.x, from.y);
    } else {
      write(cell, '关联物品', null);
      write(cell, '类型', read(cell, '关联怪物') ? read(runtime.data.单元格类型, '怪物') : null);
    }
    write(target, 'x', from.x);
    write(target, 'y', from.y);
    write(source, key, target);
    write(source, '类型', read(runtime.data.单元格类型, kind === 'monster' ? '怪物' : '物品'));
    current();
    return true;
  } catch (error) {
    if (error === expired) return false;
    throw error;
  }
}

/** Capture only the native directory-backed managed path. Ordinary legacy targets still retain
 * their historical dynamic ports, while a stale managed click cannot refund a replacement actor.
 */
export function createLocalTranslocationRelocator(runtime, actor) {
  if (!runtime.players)
    return (target, position, check) => relocateManagedScrollTarget(runtime, target, position, check);
  const players = runtime.players,
    world = runtime.state.world,
    dungeon = world.地牢;
  const floor = world.当前层数,
    attributes = actor.attributes,
    position = actor.position;
  const inventory = actor.inventory,
    equipment = actor.equipment,
    active = actor.activeScrolls;
  const rooms = world.房间列表,
    roomMap = world.房间地图;
  const statuses = world.怪物状态表,
    animations = world.怪物动画状态;
  const guard = () => {
    if (
      runtime.players !== players ||
      players.local !== actor ||
      runtime.state.world !== world ||
      world.地牢 !== dungeon ||
      world.当前层数 !== floor ||
      world.房间列表 !== rooms ||
      world.房间地图 !== roomMap ||
      world.怪物状态表 !== statuses ||
      world.怪物动画状态 !== animations ||
      actor.attributes !== attributes ||
      actor.position !== position ||
      actor.inventory !== inventory ||
      actor.equipment !== equipment ||
      actor.activeScrolls !== active
    )
      throw new TypeError('Local translocation actor or world lifetime changed');
  };
  return (target, destination, check) => {
    const result = relocateManagedScrollTarget(runtime, target, destination, () => {
      check();
      guard();
    });
    if (result !== undefined) guard();
    return result;
  };
}

/** Local/v1 selections still use the original workflow, but live managed summons must commit
 * through the same owner-lifetime lock as host-controlled swaps, before actor landing.
 */
export function relocateManagedScrollTarget(runtime, target, position, check) {
  const record = managedRecord(runtime, target);
  if (
    !record && runtime.players && !isType(runtime, target, '宠物') && isType(runtime, target, '物品') &&
    runtime.state.world.地牢[position.playerY]?.[position.playerX]?.关联物品
  ) return false;
  if (!record && (!runtime.players || !isType(runtime, target, '宠物'))) return undefined;
  const actor = runtime.players.local;
  const moved = new Error('Local translocation caster moved');
  const checkFrom = () => {
    check();
    if (actor.position.x !== position.playerX || actor.position.y !== position.playerY) throw moved;
    check();
  };
  try {
    checkFrom();
    if (!record) {
      // The deployed-pet path needs an authoritative roster. Legacy ports without a directory
      // retain their original dynamic reads/callback order, including the type lookup sequence.
      const selected = selectTarget(runtime, actor, position.targetX, position.targetY, checkFrom);
      if (selected?.target !== target || !selected.selected()) return false;
      return selected.relocation.move(position.playerX, position.playerY, checkFrom);
    }
    if (!record.current() || target.x !== position.targetX || target.y !== position.targetY) return false;
    const result = record.relocate(position.playerX, position.playerY, checkFrom);
    checkFrom();
    return result === true;
  } catch (error) {
    if (error === moved) return false;
    throw error;
  }
}

// Exact hit, then orthogonal neighbours, then diagonals. Only the host enables assistance.
const offsets = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];

function resolveTarget(session, from, clickX, clickY, check) {
  const { runtime, actor } = session;
  const world = runtime.state.world;
  const navigation = getWorldActorNavigation(runtime, actor);
  for (let i = 0; i < (session.nearby ? offsets.length : 1); i++) {
    const x = clickX + offsets[i][0], y = clickY + offsets[i][1];
    if ((x === from.x && y === from.y) || !world.地牢[y]?.[x]) continue;
    const selection = selectTarget(runtime, actor, x, y, check);
    if (!selection || selection.cell.背景类型 === runtime.data.单元格类型.墙壁) continue;
    if (runtime.players.list().some((body) =>
      body !== actor && isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y
    )) continue;
    const reachable = navigation.canTranslocate(from.x, from.y, x, y);
    check();
    if (reachable && destinationAvailable(runtime, actor, selection, from, check) && selection.selected())
      return { selection, x, y };
  }
  return null;
}

/** Commit the selected entity before actor landing, which may replace the floor or actor. */
export function translocateWorldActorScroll(session, payload, context, finish) {
  const { runtime, actor } = session,
    { targetX: x, targetY: y } = payload;
  const { check } = context,
    world = runtime.state.world;
  const invalid = () => {
    finish(session, true);
    return { used: false };
  };
  check();
  if (
    !world ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= world.地牢大小 ||
    y >= world.地牢大小 ||
    runtime.state.game.生存挑战激活
  )
    return invalid();
  const from = { x: actor.position.x, y: actor.position.y };
  const moved = new Error('Translocation caster moved during selection');
  const checkFrom = () => {
    check();
    if (actor.position.x !== from.x || actor.position.y !== from.y) throw moved;
    check();
  };
  try {
    const hit = resolveTarget(session, from, x, y, checkFrom);
    if (!hit || !relocateTarget(runtime, hit.selection, from, checkFrom)) return invalid();
    checkFrom();
    actor.position.x = hit.x;
    check();
    actor.position.y = hit.y;
    check();
    session.settled = true;
    finish(session);
    runtime.rules.turns.处理玩家着陆效果(from.x, from.y, hit.x, hit.y, actor);
    return { used: true };
  } catch (error) {
    if (error === moved) return invalid();
    throw error;
  }
}
