import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { runActorInventoryOperation } from './player-items.js';
import { getWorldActorNotification } from './world-actor-feedback.js';
import { requestWorldDeveloperFloor } from './world-team-floor-transition.js';
import { worldScrollItemPosition } from './world-actor-scroll-position.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';
import {
  DEVELOPER_FLAG,
  DEBUG_ENERGY,
  DEBUG_HEALTH,
  parseNetworkDebugCommand,
} from '../features/debug/network-commands.js';

function ensureTool(runtime, actor) {
  if ([...actor.inventory.values()].some((item) => item instanceof runtime.types.调试工具)) return;
  runActorInventoryOperation(runtime, actor, 'collectItem', new runtime.types.调试工具({}), true);
}

/** A named player's request; world mutations use the same serialized host action queue. */
export function executeWorldDeveloperAction(runtime, actor, request) {
  if (!isWorldActor(runtime, actor) || !isWorldActorPresent(runtime, actor))
    return { used: false, code: 'INVALID_ACTOR' };
  const notify = getWorldActorNotification(runtime, actor);
  if (request.command === 'enable') {
    actor.attributes[DEVELOPER_FLAG] = true;
    actor.initialAttributes[DEVELOPER_FLAG] = true;
    ensureTool(runtime, actor);
    notify('开发者模式已开启，调试指令由服务器执行。', '成功');
    return { used: true };
  }
  if (actor.attributes[DEVELOPER_FLAG] !== true) return { used: false, code: 'DEVELOPER_MODE_REQUIRED' };
  if (request.command === 'open') {
    runtime.events.emit('actor:interaction', { id: actor.id, data: { type: 'developer' } });
    return { used: true };
  }
  if (request.command === 'mode') {
    actor.attributes[request.flag] = request.enabled;
    actor.initialAttributes[request.flag] = request.enabled;
    if (request.enabled) {
      if (request.flag === DEBUG_HEALTH && actor.attributes.当前生命值 > 0)
        actor.attributes.当前生命值 = 100 + (actor.attributes.最大生命值加成 || 0);
      if (request.flag === DEBUG_ENERGY)
        actor.attributes.当前能量值 = runtime.state.game.自定义全局设置.初始能量值 || 100;
    }
    return { used: true };
  }
  if (
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    actor.isTeleporting ||
    actor.isGrappling ||
    actor.isPlacingObstacle
  )
    return { used: false, code: 'ACTOR_BUSY', message: '请先结束当前交互，再执行调试命令。' };
  try {
    if (request.command === 'teleport') {
      const { x, y } = request;
      if (
        runtime.state.game.生存挑战激活 ||
        !worldScrollItemPosition(runtime, actor, x, y, () => {}) ||
        runtime.players
          .list()
          .some(
            (other) =>
              other !== actor &&
              isWorldActorPresent(runtime, other) &&
              other.position.x === x &&
              other.position.y === y,
          )
      )
        return { used: false, code: 'TELEPORT_BLOCKED', message: '无法传送到该位置。' };
      const world = runtime.state.world;
      const roomId = world.房间地图[actor.position.y]?.[actor.position.x];
      const room = world.房间列表.find((entry) => entry.id === roomId);
      if (room?.挑战状态?.进行中 && world.房间地图[y]?.[x] !== roomId)
        failWorldActorRoomChallenge(runtime, actor, room, () => isWorldActor(runtime, actor));
      const before = { ...actor.position };
      Object.assign(actor.position, { x, y });
      runtime.rules.turns.处理玩家着陆效果.call(undefined, before.x, before.y, x, y, actor);
      notify(`已传送到 (${x}, ${y})`, '成功');
      return { used: true };
    }
    const { command, className, properties, floor } = parseNetworkDebugCommand(request.text);
    if (command === '切换楼层') return requestWorldDeveloperFloor(runtime, actor, floor);
    const Type = runtime.registry.constructors[className];
    const monster = command === '放置怪物';
    const Base = monster ? runtime.types.怪物 : runtime.types.物品;
    if (typeof Type !== 'function' || !(Type.prototype instanceof Base || Type === Base))
      return { used: false, code: 'INVALID_DEBUG_TYPE', message: '所选类名不属于对应的物品或怪物。' };
    const item = new Type(properties);
    if (command === '给予物品' && item.能否拾起 !== true)
      return {
        used: false,
        code: 'DEBUG_ITEM_NOT_PORTABLE',
        message: '该对象不能放进背包，请用“在脚下生成”。',
      };
    if (!item.自定义数据) item.自定义数据 = new Map();
    for (const [key, value] of Object.entries(properties)) {
      if (key === '数据') for (const [name, entry] of Object.entries(value)) item.自定义数据.set(name, entry);
      else item[key] = value;
    }
    if (monster) {
      const health = properties.数据?.基础生命值 ?? properties.基础生命值;
      if (health !== undefined) item.当前生命值 = health;
      item.状态 = runtime.data.怪物状态.活跃;
    }
    const used =
      command === '给予物品'
        ? runActorInventoryOperation(runtime, actor, 'collectItem', item, true)
        : Reflect.apply(
            monster ? runtime.rules.placement.放置怪物到单元格 : runtime.rules.placement.放置物品到单元格,
            undefined,
            [item, actor.position.x, actor.position.y],
          );
    if (!used)
      return { used: false, code: 'DEBUG_PLACEMENT_BLOCKED', message: '背包已满，或当前位置无法放置。' };
    notify(`${command}成功：${item.名称 ?? item.类型 ?? className}`, '成功');
    return { used: true };
  } catch (error) {
    return { used: false, code: 'INVALID_DEBUG_COMMAND', message: error.message };
  }
}
