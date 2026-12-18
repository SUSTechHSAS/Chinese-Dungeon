import { createActorTradingEffects, resolveTradingCapabilityProvider } from './player-trading-selectors.js';
import { runGamblerInteraction } from '../features/npc/gambler.js';
import { runMercenaryInteraction } from '../features/npc/mercenary.js';
import { openExplorerSession } from '../features/npc/explorer-session.js';
import { getLocalActor } from './actor-directory.js';
import { requestNetworkShop } from './network-shop-interactions.js';
import { isWorldActor } from './actor-rules.js';
import { cloneHostData, hostStateKey } from '../features/network/host-state-data.js';
import {
  PAID_GAMBLER_PRIZE_KEY,
  pendingGamblerPrizeStatus,
  retainPaidGamblerPrize,
  restorePendingGamblerPrize,
  commitPaidGamblerPrize,
  placeUncollectedGamblerPrize,
  collectPaidGamblerPrize,
} from './gambler-prize-delivery.js';

function resolveRemote(runtime, actor, capability) {
  const local = getLocalActor(runtime);
  if (actor == null || actor === local) return null;
  const provider = resolveTradingCapabilityProvider(runtime, actor, local);
  if (!provider) {
    runtime.platform?.console?.warn?.(
      `NPC capability refused for unregistered or unprovided actor ${String(actor?.id)}`,
    );
    return false;
  }
  try {
    return createActorTradingEffects(actor, provider, [capability])[capability];
  } catch (error) {
    runtime.platform?.console?.warn?.(
      `NPC capability refused because provider lacks ${capability}: ${String(error?.message || error)}`,
    );
    return false;
  }
}

export function openExplorerAcquisitionSession(runtime, npc, actor = null) {
  const local = getLocalActor(runtime);
  if (actor == null || actor === local) {
    const network = requestNetworkShop(runtime, local);
    if (network !== null) return network;
  }
  const remote = resolveRemote(runtime, actor, 'openAcquisitionWindow');
  if (remote === false) return false;
  const selected = actor ?? local;
  return openExplorerSession(selected, npc, {
    getTradeCount: (target) => target.自定义数据.get('交易次数'),
    notify: (owner, ...args) =>
      isWorldActor(runtime, owner)
        ? runtime.events?.emit?.('actor:notification', { id: owner.id, message: args[0], level: args[1] })
        : runtime.rules.notifications.显示通知.call(void 0, ...args),
    open: (_selected, target) => {
      if (remote) return remote(target);
      runtime.rules.trading.打开收购窗口.call(void 0, target, selected);
      return true;
    },
  });
}

export function runGamblerNpcInteraction(runtime, npc, actor = null) {
  const local = getLocalActor(runtime);
  if (actor == null || actor === local) {
    const network = requestNetworkShop(runtime, local);
    if (network !== null) return network;
    if (runtime.state.network?.联机模式) return false;
  }
  const remote = resolveRemote(runtime, actor, 'runGamblerInteraction');
  if (remote === false) return false;
  if (remote) return remote(npc);
  const selected = actor ?? local;
  return runGamblerInteraction(selected, npc, getLocalGamblerPorts(runtime));
}

export function runMercenaryNpcInteraction(runtime, npc, actor = null) {
  const local = getLocalActor(runtime);
  if (actor == null || actor === local) {
    const network = requestNetworkShop(runtime, local);
    if (network !== null) return network;
    if (runtime.state.network?.联机模式) return false;
  }
  const remote = resolveRemote(runtime, actor, 'runMercenaryInteraction');
  if (remote === false) return false;
  if (remote) return remote(npc);
  const selected = actor ?? local;
  return runMercenaryInteraction(selected, npc, getLocalMercenaryPorts(runtime));
}

const gamblerPorts = new WeakMap();

function getLocalGamblerPorts(runtime) {
  if (!gamblerPorts.has(runtime)) {
    const requireLocal = (actor) => {
      if (actor !== getLocalActor(runtime) || runtime.state.network?.联机模式)
        throw new TypeError('Local gambler delivery requires this runtime local player');
    };
    const sameReceipt = (npc, expected) => {
      const actual = npc.自定义数据.get(PAID_GAMBLER_PRIZE_KEY);
      return expected === null
        ? actual === undefined
        : hostStateKey(cloneHostData(actual)) === hostStateKey(expected);
    };
    gamblerPorts.set(runtime, {
      getPendingPrizeStatus: (actor, npc) => {
        requireLocal(actor);
        return pendingGamblerPrizeStatus(runtime, actor, npc);
      },
      reportPrizeReservation: (_actor) =>
        runtime.rules.notifications.显示通知.call(
          void 0,
          '赌徒处有另一位玩家已付费的待领奖品，暂不能再次抽奖。',
          '警告',
        ),
      restorePendingPrize: (actor, npc) => {
        requireLocal(actor);
        return restorePendingGamblerPrize(runtime, actor, npc);
      },
      retainPaidPrize: (actor, npc, item, fee) => {
        requireLocal(actor);
        return retainPaidGamblerPrize(runtime, actor, npc, item, fee, (expected, receipt) => {
          if (!sameReceipt(npc, expected)) throw new TypeError('Local paid prize source changed');
          npc.自定义数据.set(PAID_GAMBLER_PRIZE_KEY, receipt);
        });
      },
      placeUncollectedPrize: (actor, _npc, item) => {
        requireLocal(actor);
        return placeUncollectedGamblerPrize(runtime, actor, item, (prize, x, y) =>
          runtime.rules.placement.放置物品到单元格.call(void 0, prize, x, y),
        );
      },
      commitPaidPrize: (actor, npc, item) => {
        requireLocal(actor);
        return commitPaidGamblerPrize(runtime, actor, npc, item, (expected, fee) => {
          if (!sameReceipt(npc, expected)) throw new TypeError('Local paid prize delivery changed');
          npc.自定义数据.delete(PAID_GAMBLER_PRIZE_KEY);
          npc.自定义数据.set('抽奖费用', fee);
        });
      },
      getFee: (npc) => npc.自定义数据.get('抽奖费用'),
      setFee: (npc, value) => npc.自定义数据.set('抽奖费用', value),
      confirm: (_actor, message, callback) =>
        runtime.rules.confirmation.显示自定义确认对话框.call(void 0, message, callback, {
          kind: 'fee',
          title: '赌徒',
        }),
      deductGold: (_actor, fee) => runtime.rules.reforging.扣除金币.call(void 0, fee),
      random: () => runtime.state.game.prng.call(void 0),
      createBomb: (_actor, configuration) => new runtime.types.炸弹(configuration),
      placeItem: (_actor, item, x, y) => runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y),
      useBomb: (_actor, bomb, x, y) => {
        // Native false-use never ignites its new item. Cold still wins in useBomb.
        if (!runtime.state.world.当前天气效果.includes('严寒')) bomb.能否拾起 = false;
        return bomb.使用(false, x, y);
      },
      getAvailableDefinitions: () => runtime.rules.catalog.获取所有可用的定义.call(void 0),
      createItem: (_actor, Type, configuration) => new Type(configuration),
      getCurrentFloor: () => runtime.state.world.当前层数,
      collect: (actor, item, direct) => {
        return collectPaidGamblerPrize(runtime, actor, item, () =>
          runtime.rules.inventory.尝试收集物品.call(void 0, item, direct),
        );
      },
      getItemName: (item) => item.获取名称(),
      notify: (_actor, message, level) => runtime.rules.notifications.显示通知.call(void 0, message, level),
    });
  }
  return gamblerPorts.get(runtime);
}

const mercenaryPorts = new WeakMap();

function getLocalMercenaryPorts(runtime) {
  if (!mercenaryPorts.has(runtime)) {
    mercenaryPorts.set(runtime, {
      getFee: (npc) => npc.自定义数据.get('雇佣费用'),
      confirm: (_actor, message, callback) =>
        runtime.rules.confirmation.显示自定义确认对话框.call(void 0, message, callback, {
          kind: 'fee',
          title: '佣兵招募',
        }),
      deductGold: (_actor, fee) => runtime.rules.reforging.扣除金币.call(void 0, fee),
      findPlacement: (_actor, x, y) => runtime.rules.generation.寻找可放置位置.call(void 0, x, y),
      getActiveState: () => runtime.data.怪物状态.活跃,
      createMercenary: (actor, configuration) =>
        new runtime.types.佣兵单位({ ...configuration, 主人: actor.position }),
      placeMonster: (_actor, monster, x, y) =>
        runtime.rules.placement.放置怪物到单元格.call(void 0, monster, x, y),
      getSummons: (actor) => actor.summons,
      notify: (_actor, message, level) => runtime.rules.notifications.显示通知.call(void 0, message, level),
      clearContractCell: (_actor, npc) => {
        const cell = runtime.state.world.地牢[npc.y][npc.x];
        if (cell.关联物品 === npc) {
          cell.关联物品 = null;
          cell.类型 = null;
        }
      },
      removeContractTimer: (_actor, npc) => {
        runtime.state.world.所有计时器 = runtime.state.world.所有计时器.filter((timer) => timer !== npc);
      },
      createGold: (_actor, quantity) => new runtime.types.金币({ 数量: quantity }),
      collect: (_actor, item, direct) => runtime.rules.inventory.尝试收集物品.call(void 0, item, direct),
    });
  }
  return mercenaryPorts.get(runtime);
}
