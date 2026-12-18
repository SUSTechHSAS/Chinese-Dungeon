import { getLocalPlayerFieldSetter } from './player-context.js';
import { restorePetEquipmentReferences } from '../persistence/pets.js';
import { moveTravellingPets } from '../features/player/floor-travel.js';
import {
  restoreNetworkFloorPortals,
  restoreNetworkMonsterStatuses,
  restoreNetworkPlayerSummons,
} from '../features/network/floor-switch.js';
import {
  beginNetworkFloorSwitchPresentation,
  finishNetworkFloorSwitchPresentation,
  beginForcedNetworkFloorSwitchPresentation,
  finishForcedNetworkFloorSwitchPresentation,
  beginTypedNetworkFloorSwitchPresentation,
  revealNetworkFloorSwitchTitle,
  hideNetworkFloorTransition,
} from '../ui/network-floor-switch.js';
import { getLocalActor } from './actor-directory.js';
import {
  beginLocalNetworkTransition,
  cancelLocalNetworkTransition,
  scheduleLocalNetworkTransition,
  queueLocalNetworkTransition,
} from './network-transition.js';

const localPorts = new WeakMap();

function getLocalNetworkFloorSwitchPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const world = {
      get 当前层数() {
        return runtime.state.world.当前层数;
      },
      set 当前层数(value) {
        runtime.state.world.当前层数 = value;
      },
      get 地牢() {
        return runtime.state.world.地牢;
      },
      set 地牢(value) {
        runtime.state.world.地牢 = value;
      },
      get 所有怪物() {
        return runtime.state.world.所有怪物;
      },
      get 所有传送门() {
        return runtime.state.world.所有传送门;
      },
      set 所有传送门(value) {
        runtime.state.world.所有传送门 = value;
      },
      set 怪物状态表(value) {
        runtime.state.world.怪物状态表 = value;
      },
    };
    const effects = {
      getRestoreFloor: () => runtime.rules.persistence.恢复楼层,
      getRestoreItem: () => runtime.rules.persistence.恢复物品,
      getStatusType: () => runtime.types.状态效果,
      getSetPosition: (selected) => {
        if (selected !== actor) throw new TypeError('Network floor switch received a foreign actor');
        return getLocalPlayerFieldSetter(runtime, 'position');
      },
      getSetSpawnPosition: (selected) => {
        if (selected !== actor) throw new TypeError('Network floor switch received a foreign actor');
        return getLocalPlayerFieldSetter(runtime, 'spawnPosition');
      },
    };
    const view = {
      get document() {
        return runtime.platform.document;
      },
      get world() {
        return runtime.state.world;
      },
      effects: {
        getUpdateViewport: () => runtime.rules.camera.更新视口,
        getDrawMinimap: () => runtime.rules.minimap.绘制小地图,
        getUpdateInterface: () => runtime.rules.canvas.更新界面状态,
        getUpdateIndicators: () => runtime.rules.indicators.更新物体指示器,
        getUpdateFov: () => runtime.rules.turns.更新洞穴视野,
      },
    };

    localPorts.set(runtime, {
      actor,
      world,
      effects,
      view,
      get types() {
        return runtime.types;
      },
    });
  }
  return localPorts.get(runtime);
}

/** Present only a committed local floor change; native hydration remains the sole world owner. */
export function queueLocalNetworkFloorSwitchPresentation(runtime, fromFloor, toFloor) {
  if (!Number.isSafeInteger(fromFloor) || !Number.isSafeInteger(toFloor) || fromFloor === toFloor)
    return null;
  const state = runtime.state,
    world = state.world,
    game = state.game,
    network = state.network,
    player = state.player,
    ui = state.ui,
    directory = runtime.players,
    actor = getLocalActor(runtime),
    session = runtime.session,
    socket = network.socket,
    transportSocket = session?.transport?.socket,
    document = runtime.platform.document,
    recipient = network.本地玩家ID,
    seed = game.当前游戏种子,
    setupSeed = game.联机开局配置?.seed,
    dungeon = world.地牢;
  const isCurrent = () =>
    runtime.disposed !== true &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    state.network === network &&
    state.player === player &&
    state.ui === ui &&
    runtime.players === directory &&
    getLocalActor(runtime) === actor &&
    runtime.session === session &&
    network.socket === socket &&
    session?.transport?.socket === transportSocket &&
    runtime.platform.document === document &&
    network.联机模式 === true &&
    network.本地玩家ID === recipient &&
    world.当前层数 === toFloor &&
    game.当前游戏种子 === seed &&
    game.联机开局配置?.seed === setupSeed &&
    !ui?.死亡界面已显示 &&
    game.游戏状态 !== '死亡界面' &&
    game.游戏状态 !== '胜利' &&
    actor.attributes?.当前生命值 > 0;
  if (!isCurrent()) return null;
  return queueLocalNetworkTransition(
    runtime,
    () => beginTypedNetworkFloorSwitchPresentation({ document }, fromFloor, toFloor),
    hideNetworkFloorTransition,
    {
      // An arm belongs to this exact committed snapshot. Once visible, normal same-floor
      // copy-on-write state updates must not cancel it merely by replacing the dungeon array.
      matchesSnapshot: () => isCurrent() && world.地牢 === dungeon,
      isCurrent,
      reveal: revealNetworkFloorSwitchTitle,
      revealDelay: 200,
      delay: 1200,
    },
  );
}

export function applyLocalNetworkFloorSwitch(runtime, data, selectedActor = getLocalActor(runtime)) {
  const ports = getLocalNetworkFloorSwitchPorts(runtime);
  if (selectedActor !== ports.actor) throw new TypeError('Network floor switch received a foreign actor');
  const transition = beginLocalNetworkTransition(runtime, () =>
    beginNetworkFloorSwitchPresentation(ports.view, () => data.层数),
  );
  try {
    const instances = new Map();
    const restored = ports.effects
      .getRestoreFloor()
      .call(void 0, data.层数, data.地图数据, instances, new Map());
    restorePetEquipmentReferences(instances, runtime.types, {
      restoreItem: (record) => ports.effects.getRestoreItem().call(void 0, record, new Map()),
    });

    runtime.state.world.当前层数 = data.层数;
    runtime.state.world.地牢 = restored.地牢数组;
    runtime.state.world.地牢大小 = runtime.state.world.地牢.length;
    Reflect.apply(ports.effects.getSetPosition(selectedActor), undefined, [data.玩家]);
    runtime.state.world.房间列表 = restored.房间列表;
    runtime.state.world.门实例列表 = restored.门实例列表;
    runtime.state.world.上锁房间列表 = restored.上锁房间列表;
    runtime.state.world.已访问房间 = restored.已访问房间;
    runtime.state.world.已揭示洞穴格子 = restored.已揭示洞穴格子;
    runtime.state.world.地牢生成方式 = restored.地牢生成方式;
    runtime.state.world.房间地图 = restored.房间地图;
    runtime.state.world.所有怪物 = restored.所有怪物;
    runtime.state.world.所有计时器 = restored.所有计时器;
    Reflect.apply(ports.effects.getSetSpawnPosition(selectedActor), undefined, [restored.玩家初始位置]);
    runtime.state.world.当前天气效果 = restored.当前天气效果 || [];

    const getPortalRecords = () => data.地图数据.所有传送门;
    restoreNetworkFloorPortals(ports, getPortalRecords, instances);
    const getSerializedMonsters = () => data.地图数据.序列化怪物列表;
    restoreNetworkMonsterStatuses(ports, getSerializedMonsters);
    const getSummonIndexes = () => data.地图数据.序列化玩家仆从索引;
    restoreNetworkPlayerSummons(selectedActor, ports, getSummonIndexes);

    scheduleLocalNetworkTransition(runtime, transition, (view, isCurrent) => {
      finishNetworkFloorSwitchPresentation(ports.view, view);
      if (isCurrent() && ports.actor.activePets) moveTravellingPets(ports);
    });
  } catch (error) {
    cancelLocalNetworkTransition(runtime);
    throw error;
  }
}

export function applyLocalForcedNetworkFloorSwitch(runtime, data) {
  const ports = getLocalNetworkFloorSwitchPorts(runtime);
  const transition = beginLocalNetworkTransition(runtime, () =>
    beginForcedNetworkFloorSwitchPresentation(ports.view, () => data.层数),
  );
  if (transition) {
    scheduleLocalNetworkTransition(runtime, transition, (view) => {
      finishForcedNetworkFloorSwitchPresentation(view);
      runtime.state.world.当前层数 = data.层数;
      runtime.rules.canvas.更新界面状态.call(void 0);
    });
  }
}
