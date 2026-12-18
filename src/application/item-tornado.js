import {
  collectTornadoItem,
  removeTornadoItem,
  triggerTornadoItem,
  updateTornadoItem,
} from '../features/items/tornado-item.js';
import { assertRuleActor, statusTypeFor } from './actor-rules.js';

export const id = 'application/item-tornado';

const worldPortsByRuntime = new WeakMap();
const actorPortsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  // The local player, or another player's body (application/world-actors.js).
  assertRuleActor(runtime, actor, 'Tornado item collection');
}

function createWorldPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    timers: {
      get: () => runtime.state.world.所有计时器,
      set: (value) => {
        runtime.state.world.所有计时器 = value;
      },
    },
  });
  return {
    world,
    data: {
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
    },
    effects: {
      draw: () => runtime.rules.renderer.绘制.call(void 0),
    },
  };
}

function getWorldPorts(runtime) {
  if (!worldPortsByRuntime.has(runtime)) worldPortsByRuntime.set(runtime, createWorldPorts(runtime));
  return worldPortsByRuntime.get(runtime);
}

function createActorPorts(runtime) {
  return {
    createStun(actor, item) {
      assertLocalActor(runtime, actor);
      const color = runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.眩晕];
      const StatusEffect = statusTypeFor(runtime, actor);
      return new StatusEffect(
        '眩晕',
        color,
        runtime.state.render.图标映射.眩晕,
        item.自定义数据.get('眩晕回合'),
        null,
        null,
        actor,
      );
    },
  };
}

function getActorPorts(runtime) {
  if (!actorPortsByRuntime.has(runtime)) actorPortsByRuntime.set(runtime, createActorPorts(runtime));
  return actorPortsByRuntime.get(runtime);
}

export function removeTornadoItemForRuntime(runtime, item) {
  return removeTornadoItem(item, getWorldPorts(runtime));
}

export function triggerTornadoItemForRuntime(runtime, item) {
  return triggerTornadoItem(item, getWorldPorts(runtime));
}

export function updateTornadoItemForRuntime(runtime, item) {
  return updateTornadoItem(item, getWorldPorts(runtime));
}

export function collectTornadoItemForRuntime(runtime, item, enterer, actor) {
  if (enterer === '玩家') assertLocalActor(runtime, actor);
  return collectTornadoItem(enterer, item, actor, {
    ...getWorldPorts(runtime),
    actor: getActorPorts(runtime),
  });
}
