import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillSource } from '../features/monsters/skill-target.js';
import { damageArchmage } from '../features/monsters/archmage-damage.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { getWorldActorMonsterDamageCheck, getWorldActorMonsterDamageCredit } from './monster-damage-credit.js';
import { guardMonsterDamagePorts } from './monster-damage-guard.js';
import { captureWorldBossExitDamage, runWorldBossExitDamage } from './world-boss-exits.js';
import { canCollectAfterMonsterDeath } from './monster-death-collection.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();
const refuse = () => false;

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime) && !isWorldActor(runtime, actor))
    throw new TypeError('Archmage damage requires this runtime local actor');
}

function createPorts(runtime) {
  const check = (actor) => requireLocalActor(runtime, actor);
  return {
    world: {
      get monsterStatuses() {
        return runtime.state.world.怪物状态表;
      },
      get monsterAnimations() {
        return runtime.state.world.怪物动画状态;
      },
      getKillCount(actor) {
        check(actor);
        return runtime.state.world.已击杀怪物数;
      },
      setKillCount(actor, value) {
        check(actor);
        runtime.state.world.已击杀怪物数 = value;
      },
      getRoomByName(actor, name) {
        check(actor);
        return runtime.state.world.房间列表.find((room) => room.名称 === name);
      },
      getRoomAt(actor, y, x) {
        check(actor);
        return runtime.state.world.房间列表[runtime.state.world.房间地图[y][x]];
      },
      getCell(actor, y, x) {
        check(actor);
        return runtime.state.world.地牢[y]?.[x];
      },
      getTimers(actor) {
        check(actor);
        return runtime.state.world.所有计时器;
      },
      getMonsters(actor) {
        check(actor);
        return runtime.state.world.所有怪物;
      },
      setMonsters(actor, monsters) {
        check(actor);
        runtime.state.world.所有怪物 = monsters;
      },
    },
    game: {
      getChineseMode(actor) {
        check(actor);
        return runtime.state.game.中文模式;
      },
      getInitialEnergy(actor) {
        check(actor);
        return runtime.state.game.自定义全局设置.初始能量值;
      },
      getMode(actor) {
        check(actor);
        return runtime.state.game.游戏状态;
      },
      getRandom(actor) {
        check(actor);
        return runtime.state.game.prng;
      },
    },
    data: {
      getItemCellType(actor) {
        check(actor);
        return runtime.data.单元格类型.物品;
      },
      getDownstairsCellType(actor) {
        check(actor);
        return runtime.data.单元格类型.楼梯下楼;
      },
    },
    types: {
      getPet(actor) {
        check(actor);
        return runtime.types.宠物;
      },
      getWizardStaff(actor) {
        check(actor);
        return runtime.types.魔法师法杖;
      },
      getMasterEnchantmentScroll(actor) {
        check(actor);
        return runtime.types.大师附魔卷轴;
      },
      getSmallBookPet(actor) {
        check(actor);
        return runtime.types.小书魔;
      },
      getFlag(actor) {
        check(actor);
        return runtime.types.旗帜;
      },
    },
    render: {
      getDownstairsIcon(actor) {
        check(actor);
        return runtime.state.render.楼梯图标.下楼;
      },
    },
    placement: {
      getPlaceItem(actor) {
        check(actor);
        return runtime.rules.placement.放置物品到单元格;
      },
      getPlaceItemInRoom(actor) {
        check(actor);
        return runtime.rules.placement.放置物品到房间;
      },
    },
    rooms: {
      getGenerateRewards(actor) {
        check(actor);
        return runtime.rules.rooms.生成奖励;
      },
      getPlaceStairs(actor) {
        check(actor);
        return runtime.rules.rooms.放置楼梯;
      },
    },
    inventory: {
      canCollectAfterDeath: (actor) => canCollectAfterMonsterDeath(runtime, actor),
      getTryCollectItem(actor) {
        check(actor);
        return isWorldActor(runtime, actor)
          ? (item) => runActorInventoryOperation(runtime, actor, 'collectItem', item)
          : runtime.rules.inventory.尝试收集物品;
      },
    },
    notifications: {
      getShow(actor) {
        check(actor);
        return isWorldActor(runtime, actor) ? () => undefined : runtime.rules.notifications.显示通知;
      },
    },
    effects: {
      getDamageCredit: (monster, source) => getWorldActorMonsterDamageCredit(runtime, monster, source),
      getKillHint(actor) {
        check(actor);
        return runtime.data.击杀提示;
      },
      getUpdateKillHint(actor, hint) {
        check(actor);
        return hint.更新;
      },
      getGainExperience(actor, pet) {
        check(actor);
        return pet.获得经验;
      },
      getRestoreBackground(actor, monster) {
        check(actor);
        return monster.恢复背景类型;
      },
      getHitAnimation(actor, monster) {
        check(actor);
        return monster.触发受击动画;
      },
      getHealthBar(actor, monster) {
        check(actor);
        return monster.绘制血条;
      },
    },
  };
}

function getPorts(runtime, actor, ticket = null) {
  requireLocalActor(runtime, actor);
  if (!localPorts.has(runtime)) localPorts.set(runtime, createPorts(runtime));
  const ports = localPorts.get(runtime);
  if (runtime.players?.localIsObserver === true) {
    const placeStairs = ticket ? (room, icon, type) => ticket.placeStairs(room, icon, type) : refuse;
    return {
      ...ports,
      rooms: {
        ...ports.rooms,
        getPlaceStairs(actor) {
          requireLocalActor(runtime, actor);
          return placeStairs;
        },
      },
    };
  }
  return ports;
}

/** Only a standing physical body satisfies the native positional gate; credit stays separate. */
export function damageLocalArchmage(runtime, monster, amount, source) {
  const ticket = captureWorldBossExitDamage(runtime, monster, 'archmage');
  return runWorldBossExitDamage(runtime, ticket, (scope) => {
    const targeting = getLocalMonsterTargetingScope(runtime);
    const gate = runtime.players?.localIsObserver === true
      ? { actors: targeting.actors.filter((actor) => isMonsterActorTargetable(runtime, actor)) }
      : targeting;
    const target = resolveMonsterSkillSource(gate, source);
    if (!target) return false;
    requireLocalActor(runtime, target.actor);
    const ports = guardMonsterDamagePorts(
      getPorts(runtime, target.actor, scope),
      getWorldActorMonsterDamageCheck(runtime, monster, source),
    );
    return damageArchmage(target, monster, amount, source, ports);
  });
}
