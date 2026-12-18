import { completeTutorial, enterTutorialLayer, leaveTutorialLayer } from '../features/tutorial/session.js';
import { generateTutorialDungeon } from '../features/tutorial/dungeon.js';
import { resetTutorialPlayer } from '../features/tutorial/player-reset.js';
import { setTutorialSkipButtonVisible } from '../ui/tutorial/session.js';
import { getLocalProfessionApplication } from './professions.js';
import { getLocalActor } from './actor-directory.js';

function requireLocalActor(runtime, actor, operation) {
  if (actor == null) throw new TypeError(`${operation} requires an explicit actor`);
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError(`${operation} only has the existing local-player capability`);
  }
  return actor;
}

function localActorForLegacyCall(runtime, actor, operation) {
  return actor === undefined ? getLocalActor(runtime) : requireLocalActor(runtime, actor, operation);
}

function liveState(runtime, bindings) {
  const state = {};
  for (const [name, domain, key] of bindings) {
    Object.defineProperty(state, name, {
      get: () => runtime.state[domain][key],
      set: (value) => {
        runtime.state[domain][key] = value;
      },
    });
  }
  return state;
}

function tutorialDungeonPorts(runtime) {
  const world = liveState(runtime, [
    ['size', 'world', '地牢大小'],
    ['dungeon', 'world', '地牢'],
    ['rooms', 'world', '房间列表'],
    ['lockedRooms', 'world', '上锁房间列表'],
    ['monsters', 'world', '所有怪物'],
    ['doorInstances', 'world', '门实例列表'],
    ['roomMap', 'world', '房间地图'],
    ['visitedRooms', 'world', '已访问房间'],
  ]);
  const data = {
    get colors() {
      return runtime.data.颜色表;
    },
    get cellTypes() {
      return runtime.data.单元格类型;
    },
    get downStairsIcon() {
      return runtime.state.render.楼梯图标.下楼;
    },
  };
  const typeBindings = [
    ['cell', '单元格'],
    ['steelSword', '钢制长剑'],
    ['monster', '怪物'],
    ['key', '钥匙'],
    ['gold', '金币'],
    ['cleanseScroll', '清净卷轴'],
    ['ragePotion', '狂暴药水'],
    ['frozenMonster', '冰冻怪物'],
    ['iceShield', '冰盾'],
    ['merchant', '神秘商人'],
    ['altar', '物品祭坛'],
    ['pet', '宠物'],
  ];
  const types = {};
  for (const [name, key] of typeBindings) {
    Object.defineProperty(types, name, { get: () => runtime.types[key] });
  }
  const ruleBindings = [
    ['getPlaceRoom', 'rooms', '放置房间'],
    ['getConnectRooms', 'rooms', '连接房间'],
    ['getGenerateCorridor', 'rooms', '生成走廊'],
    ['getGenerateWalls', 'rooms', '生成墙壁'],
    ['getPlaceItemInRoom', 'placement', '放置物品到房间'],
    ['getPlaceMonsterAt', 'placement', '放置怪物到单元格'],
    ['getPlaceStairs', 'rooms', '放置楼梯'],
    ['getUpdateRoomWalls', 'rooms', '更新房间墙壁'],
    ['getUpdateViewport', 'camera', '更新视口'],
    ['getDraw', 'renderer', '绘制'],
  ];
  const effects = {};
  for (const [name, domain, key] of ruleBindings) {
    effects[name] = () => runtime.rules[domain][key];
  }
  return { world, data, types, effects };
}

function tutorialPlayerResetPorts(runtime) {
  const types = {
    get debugTool() {
      return runtime.types.调试工具;
    },
  };
  return {
    settings: {
      get initialHealth() {
        return runtime.state.game.自定义全局设置.初始生命值;
      },
      get initialEnergy() {
        return runtime.state.game.自定义全局设置.初始能量值;
      },
      get developerMode() {
        return runtime.state.game.开发者模式;
      },
    },
    types,
    effects: {
      getUnequipScroll: (_actor, scroll) => scroll.卸下,
      getRemoveStatus: (_actor, status) => status.移除状态,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
      getApplyProfession: (actor) => getLocalProfessionApplication(runtime, actor),
      getCollectItem: () => runtime.rules.inventory.尝试收集物品,
    },
  };
}

export function resetLocalTutorialPlayer(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial player reset');
  resetTutorialPlayer(actor, tutorialPlayerResetPorts(runtime));
}

export function generateLocalTutorialDungeon(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial dungeon generation');
  generateTutorialDungeon(actor, tutorialDungeonPorts(runtime));
}

export function enterLocalTutorialLayer(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial entry');
  enterTutorialLayer(runtime.state.game, runtime.state.ui);
  setTutorialSkipButtonVisible(runtime.platform.document, true);
  Reflect.apply(runtime.rules.tutorial.生成教程地牢, void 0, [actor]);
  Reflect.apply(runtime.platform.setTimeout, void 0, [
    () => Reflect.apply(runtime.rules.tutorial.显示教程提示, void 0, [false, actor]),
    200,
  ]);
  Reflect.apply(runtime.rules.indicators.更新物体指示器, void 0, []);
  runtime.state.world.所有怪物.forEach((monster) => {
    monster.绘制血条();
  });
  Reflect.apply(runtime.rules.turns.更新洞穴视野, void 0, []);
}

export function skipLocalTutorial(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial exit');
  leaveTutorialLayer(runtime.state.game);
  setTutorialSkipButtonVisible(runtime.platform.document, false);
  runtime.state.world.所有怪物.forEach((monster) => {
    monster.绘制血条(true);
    if (runtime.state.world.地牢[monster.y] && runtime.state.world.地牢[monster.y][monster.x]) {
      runtime.state.world.地牢[monster.y][monster.x].关联怪物 = null;
    }
  });
  runtime.state.world.所有怪物 = [];
  actor.activePets = [];
  Reflect.apply(runtime.rules.tutorial.重置玩家状态, void 0, [actor]);
  completeTutorial(runtime.state.game);
  Reflect.apply(runtime.rules.floors.切换楼层, void 0, [0]);
  Reflect.apply(runtime.rules.turns.更新洞穴视野, void 0, []);
}

export function bindLocalTutorialPlayerReset(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial player reset');
  return runtime.rules.tutorial.重置玩家状态;
}

export function bindLocalTutorialEntry(runtime, actor) {
  requireLocalActor(runtime, actor, 'Tutorial entry');
  return runtime.rules.tutorial.进入教程层;
}

export function enterTutorialLayerFromLegacy(runtime, actor) {
  return enterLocalTutorialLayer(runtime, localActorForLegacyCall(runtime, actor, 'Tutorial entry'));
}

export function skipTutorialFromLegacy(runtime, actor) {
  return skipLocalTutorial(runtime, localActorForLegacyCall(runtime, actor, 'Tutorial exit'));
}

export function resetTutorialPlayerFromLegacy(runtime, actor) {
  return resetLocalTutorialPlayer(runtime, localActorForLegacyCall(runtime, actor, 'Tutorial player reset'));
}

export function generateTutorialDungeonFromLegacy(runtime, actor) {
  return generateLocalTutorialDungeon(
    runtime,
    localActorForLegacyCall(runtime, actor, 'Tutorial dungeon generation'),
  );
}
