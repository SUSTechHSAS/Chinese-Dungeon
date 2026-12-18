import { runtimeDateNow } from './runtime-clock.js';

import { isPlayerContext } from '../features/player/context.js';
import { hideMinimapContainer } from '../ui/game/start.js';
import { getLocalActor } from './actor-directory.js';
import { restoreWorldRecipeSession } from './world-recipe-knowledge.js';
import { acceptsGameRestoreVersion } from '../persistence/game-restoration.js';

const startsByRuntime = new WeakMap();

export function registerGameStartImplementation(runtime, implementation) {
  if (typeof implementation !== 'function') throw new TypeError('Game start implementation is required');
  if (startsByRuntime.has(runtime)) throw new Error('Game start implementation already registered');
  startsByRuntime.set(runtime, implementation);
}

export function startGameForActor(runtime, actor, args, receiver = void 0) {
  if (!isPlayerContext(actor)) throw new TypeError('Game start requires an explicit player actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Game start only has the existing local-player capability');
  const implementation = startsByRuntime.get(runtime) ?? runtime.rules.lifecycle.启动游戏;
  return Reflect.apply(implementation, receiver, [actor, ...Array.from(args)]);
}

export function startGameForRuntime(runtime, args, receiver = void 0) {
  return startGameForActor(runtime, getLocalActor(runtime), args, receiver);
}

export async function startLocalGame(
  runtime,
  actor,
  存档数据 = null,
  是否是创意关卡 = false,
  种子 = null,
  职业 = null,
) {
  if (!isPlayerContext(actor)) throw new TypeError('Game start requires an explicit player actor');
  if (存档数据 && !acceptsGameRestoreVersion(存档数据, runtime.data.游戏版本)) {
    // Let the original decoder report its shared admission refusal exactly once, before
    // changing any existing recipe knowledge, seed, RNG function/state or introduction plan.
    await runtime.rules.persistence.恢复游戏状态.call(void 0, 存档数据, 是否是创意关卡);
    return false;
  }
  restoreWorldRecipeSession(runtime);

  if (存档数据) {
    runtime.platform.console.log('正在加载存档...', 存档数据);
    try {
      runtime.state.game.当前游戏种子 = 存档数据.当前游戏种子 || runtimeDateNow(runtime).toString();
      runtime.rules.random.初始化随机数生成器.call(void 0, runtime.state.game.当前游戏种子);
      runtime.rules.spawning.生成怪物引入计划.call(void 0);

      const restored = await runtime.rules.persistence.恢复游戏状态.call(void 0, 存档数据, 是否是创意关卡);
      if (restored !== true) return false;
      runtime.rules.turns.处理玩家着陆效果.call(
        void 0,
        actor.position.x,
        actor.position.y,
        actor.position.x,
        actor.position.y,
        actor,
      );
      if (存档数据.配方信息) {
        restoreWorldRecipeSession(runtime, 存档数据.配方信息);
      }
      if (是否是创意关卡) runtime.state.game.是否是自定义关卡 = true;
      if (存档数据.强制动画模式) runtime.state.render.切换动画 = 存档数据.强制动画模式;

      runtime.rules.canvas.初始化canvas.call(void 0);

      runtime.rules.camera.更新视口.call(void 0);
      runtime.rules.inventory.更新背包显示.call(void 0);
      runtime.rules.equipment.更新装备显示.call(void 0);
      runtime.rules.canvas.更新界面状态.call(void 0);
      runtime.rules.indicators.更新物体指示器.call(void 0);

      runtime.state.game.最高教程阶段 = 存档数据.教程?.最高阶段 || 6;
      runtime.state.game.是否为教程层 = false;

      runtime.rules.notifications.显示通知.call(void 0, '存档加载成功！', '成功');
      runtime.rules.portals.处理沉浸式传送门.call(void 0, actor);
      runtime.rules.renderer.绘制.call(void 0);
    } catch (错误) {
      runtime.platform.console.error('加载存档失败:', 错误);
      runtime.rules.notifications.显示通知.call(void 0, '加载存档失败', '错误');
      runtime.rules.menu.显示主菜单.call(void 0);
      return false;
    }
  } else {
    runtime.rules.lifecycle.重置所有游戏状态.call(void 0);
    runtime.rules.canvas.初始化canvas.call(void 0);
    runtime.state.game.当前游戏种子 = 种子 || runtimeDateNow(runtime).toString();
    runtime.rules.random.初始化随机数生成器.call(void 0, runtime.state.game.当前游戏种子);
    runtime.rules.spawning.生成怪物引入计划.call(void 0);
    if (职业) actor.profession = 职业;

    hideMinimapForSmallScreen(runtime);

    runtime.state.game.游戏开始时间 = runtimeDateNow(runtime);
    runtime.state.world.所有怪物 = [];
    actor.activePets = [];
    runtime.rules.tutorial.重置玩家状态.call(void 0, actor);
    runtime.state.game.最高教程阶段 = 6;
    runtime.state.world.当前层数 = 0;
    await runtime.rules.generation.生成地牢.call(void 0);

    actor.position.x = actor.spawnPosition.x;
    actor.position.y = actor.spawnPosition.y;
    runtime.rules.camera.更新视口.call(void 0);
    runtime.rules.minimap.绘制小地图.call(void 0);
    runtime.rules.canvas.更新界面状态.call(void 0);
    runtime.rules.indicators.更新物体指示器.call(void 0);
    runtime.rules.turns.更新洞穴视野.call(void 0);
    runtime.state.world.所有怪物.forEach((m) => {
      m.绘制血条(true);
    });
    runtime.rules.movement.移动玩家.call(void 0, 0, 0);
  }
  if (runtime.state.game.已初始化 > 0) runtime.rules.renderLoop.动画帧.call(void 0);
  if (runtime.state.game.已初始化 > 0) runtime.rules.equipment.初始化装备系统.call(void 0);
  if (runtime.state.game.已初始化 > 0) runtime.rules.inventory.初始化背包事件监听.call(void 0);
  runtime.rules.minimap.绘制小地图.call(void 0);
  runtime.rules.turns.更新洞穴视野.call(void 0);
  runtime.rules.menu.隐藏主菜单.call(void 0);
  runtime.rules.inventory.整理背包.call(void 0, true);
  return true;
}

/** Keep the legacy new-game threshold while application owns the browser/UI effect. */
export function hideMinimapForSmallScreen(runtime) {
  if (runtime.platform.window.innerWidth < 769) hideMinimapContainer(runtime.platform.document);
}
