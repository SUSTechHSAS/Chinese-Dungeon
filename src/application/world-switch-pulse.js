import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { getSwitchActionContext } from './switch-action-context.js';
import { getRegisteredDamageCapabilityProvider } from './player-damage-selectors.js';

/** Keep native method calls local; only source-sensitive script/notice capabilities follow the cause. */
export function prepareWorldSwitchPulsePorts(runtime, pulser, base) {
  const context = getSwitchActionContext(runtime);
  if (!(runtime.players instanceof ActorDirectory) && !context) return base;
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数;
  const current = () =>
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    (!context || context.current()) &&
    dungeon[pulser.y]?.[pulser.x]?.关联物品 === pulser;
  const itemCurrent = (item) => current() && dungeon[item.y]?.[item.x]?.关联物品 === item;
  const ports = { ...base, current, itemCurrent };
  if (!context || context.actor === getLocalActor(runtime)) return ports;
  const actor = context.actor;
  const notify = (message, level = '信息') => {
    if (current()) runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
  };
  ports.notifications = { show: notify };
  ports.sign = {
    show(item) {
      if (itemCurrent(item)) notify(item.自定义数据.get('内容') || '');
    },
  };
  ports.generator = {
    ...base.generator,
    run(_executionActor, item, code) {
      if (!itemCurrent(item)) return false;
      // The existing parameter contract is actor-scoped; arbitrary globals inside trusted map
      // scripts are not sandboxed or rewritten. Retained callbacks cannot reach a replaced actor.
      const guard =
        (run) =>
        (...args) =>
          itemCurrent(item) ? run(...args) : false;
      const death = guard((cause) => {
        const provider = getRegisteredDamageCapabilityProvider(runtime, actor);
        const die = provider?.getDeath(actor);
        if (typeof die !== 'function') throw new TypeError('Switch script requires actor-owned death');
        if (!itemCurrent(item)) return false;
        actor.attributes.当前生命值 = 0;
        return die(cause);
      });
      const run = new runtime.platform.Function(
        '玩家',
        '地牢',
        '当前发生器',
        '触发单元格',
        '所有怪物',
        '所有计时器',
        '显示通知',
        '添加日志',
        '放置物品到单元格',
        '放置怪物到单元格',
        '玩家死亡',
        code,
      );
      return run(
        actor.position,
        dungeon,
        item,
        dungeon[item.y][item.x],
        world.所有怪物,
        world.所有计时器,
        guard(notify),
        guard(notify),
        guard((...args) => runtime.rules.placement.放置物品到单元格.call(void 0, ...args)),
        guard((...args) => runtime.rules.placement.放置怪物到单元格.call(void 0, ...args)),
        death,
      );
    },
  };
  return ports;
}
