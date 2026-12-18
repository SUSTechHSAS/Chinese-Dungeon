import { spendEnergy } from '../features/player/actor-resources.js';
import { generateWalls } from '../features/world/room-geometry.js';
import { markLocalIlluminationStale } from './lighting.js';
import { isWorldActor } from './actor-rules.js';

/** Original five-energy wall mutation, selected on the physical body, never the observer. */
export function digWorldActorWall(runtime, actor, dx, dy, isCurrent) {
  const state = runtime.state;
  const world = state.world;
  const dungeon = world.地牢;
  const size = world.地牢大小;
  const tags = runtime.data.单元格类型;
  const x = actor.position.x + Math.sign(dx);
  const y = actor.position.y + Math.sign(dy);
  const cell = dungeon[y]?.[x];
  const origin = dungeon[actor.position.y]?.[actor.position.x];
  const current = () =>
    isCurrent() &&
    isWorldActor(runtime, actor) &&
    runtime.state === state &&
    state.world === world &&
    world.地牢 === dungeon &&
    world.地牢大小 === size &&
    runtime.data.单元格类型 === tags &&
    dungeon[y]?.[x] === cell;
  if (!current()) return { ok: false, dug: false };
  if (
    !actor.attributes.能挖掘墙壁 ||
    state.game.生存挑战激活 ||
    !(dx || dy) ||
    tags?.墙壁 === undefined ||
    cell?.背景类型 !== tags.墙壁 ||
    !origin
  )
    return { ok: true, dug: false };
  const background = origin.背景类型;
  const paid = spendEnergy(actor, 5, false, {
    getInfiniteEnergy: () =>
      (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
      Boolean(state.editor?.调试无限能量),
    getInitialEnergy: () => state.game.自定义全局设置?.初始能量值 ?? 100,
    getRefreshEquipment: () => () => {},
    getNotify: () => () => {},
  });
  if (!current()) return { ok: false, dug: false };
  if (!paid) {
    runtime.events?.emit?.('actor:notification', {
      id: actor.id,
      message: '能量不足，无法挖掘！',
      type: '错误',
    });
    return { ok: false, dug: false };
  }
  cell.背景类型 = background;
  // Pinned geometry ports prevent an unrelated replaced world from being selected mid-rebuild.
  generateWalls({
    world: { dungeon, dungeonSize: size },
    cellTypes: {
      wall: tags.墙壁,
      room: tags.房间,
      corridor: tags.走廊,
      door: tags.门,
      lockedDoor: tags.上锁的门,
    },
  });
  markLocalIlluminationStale(runtime);
  return { ok: current(), dug: true };
}
