import { damageMonster } from '../features/monsters/damage.js';
import { getLocalActor, getLocalActorScope } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import {
  getWorldActorMonsterDamageCredit,
  getWorldActorMonsterDamageCheck,
} from './monster-damage-credit.js';
import { guardMonsterDamagePorts } from './monster-damage-guard.js';
import { withLocalIlluminationInvalidation } from './lighting.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { captureMonsterAudioRecipients, recordCapturedActorAudioWithRuntime } from './audio-feedback.js';
import { canCollectAfterMonsterDeath } from './monster-death-collection.js';
import { pruneChaosRiftTimers } from '../features/monsters/chaos-rift-lifecycle.js';
import { isWorldActorPresent } from './world-actor-presence.js';

const localPorts = new WeakMap();

/** Local-only selectors preserve subclass dispatch; explicit actors must supply their own operations. */
function getLocalMonsterDamagePorts(runtime, Monster) {
  let byType = localPorts.get(runtime);
  if (!byType) localPorts.set(runtime, (byType = new WeakMap()));
  if (!byType.has(Monster)) {
    const world = {};
    for (const [name, key] of [
      ['monsterStatuses', '怪物状态表'],
      ['monsterAnimations', '怪物动画状态'],
      ['dungeon', '地牢'],
      ['size', '地牢大小'],
      ['monsters', '所有怪物'],
      ['weather', '当前天气效果'],
      ['killCount', '已击杀怪物数'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
          if (key === '所有怪物') pruneChaosRiftTimers(runtime.state.world, value);
        },
      });
    const data = {};
    for (const [name, key] of [
      ['environments', '环境类型'],
      ['cellTypes', '单元格类型'],
      ['colors', '颜色表'],
      ['monsterStates', '怪物状态'],
    ])
      Object.defineProperty(data, name, { get: () => runtime.data[key] });
    const types = { monster: Monster };
    for (const [name, key] of [
      ['pet', '宠物'],
      ['weapon', '武器类'],
      ['archmage', '大魔法师'],
      ['centipede', '蜈蚣怪物'],
      ['centipedePart', '蜈蚣部位'],
      ['resurrector', '复活怪物'],
      ['doll', '娃娃怪物'],
      ['ghost', '幽灵怪物'],
      ['cell', '单元格'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    const settings = {
      get chineseMode() {
        return runtime.state.game.中文模式;
      },
      get multiplayer() {
        return runtime.state.network.联机模式;
      },
      get localIsObserver() {
        return runtime.players?.localIsObserver === true;
      },
      get initialEnergy() {
        return runtime.state.game.自定义全局设置.初始能量值;
      },
    };
    const effects = {
      getDamageCredit: (monster, source) => getWorldActorMonsterDamageCredit(runtime, monster, source),
      getRandom: () => runtime.state.game.prng,
      getFloatingText: () => runtime.rules.effects.显示浮动文字,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getDamageActor: () => runtime.rules.combat.伤害玩家,
      getLog: () => runtime.rules.notifications.添加日志,
      getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
      getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
      canCollectAfterDeath: (actor) => canCollectAfterMonsterDeath(runtime, actor),
      getCollectItem: (actor) =>
        isWorldActor(runtime, actor)
          ? (item) => runActorInventoryOperation(runtime, actor, 'collectItem', item)
          : runtime.rules.inventory.尝试收集物品,
      getAudio: () => runtime.data.音效管理器,
      getPlayAudio: (_actor, audio) => audio.播放音效,
      getKillHint: () => runtime.data.击杀提示,
      getUpdateKillHint: (_actor, hint) => hint.更新,
      getRemoveStatus: (_actor, status) => status.移除状态,
      getTriggerSkill: (_actor, monster) => monster.触发技能,
      getHitAnimation: (_actor, monster) => monster.触发受击动画,
      getGainPetExperience: (_actor, pet) => pet.获得经验,
      getRestoreBackground: (_actor, monster) => monster.恢复背景类型,
      getQueueResurrection: (_actor, monster) => monster.加入复活怪物,
      getUseBomb: (_actor, bomb) => bomb.使用,
      getRollLootBuffs(actor, monster) {
        const method = monster.尝试添加随机词条到掉落物;
        if (method !== Monster.prototype.尝试添加随机词条到掉落物) return method;
        return (item) => Reflect.apply(method, monster, [item, actor]);
      },
      getKnockbackDestination: (_actor, monster) => monster.计算最大甩飞位置,
      getSavePosition: (_actor, monster) => monster.保存新位置类型,
      getTerrainEffect: (_actor, monster) => monster.处理地形效果,
      getHealthBar: (_actor, monster) => monster.绘制血条,
      getMaxHealth: (_actor, monster) => monster.生命值,
      getDropRate: (_actor, monster) => monster.物品掉率,
      getBombType: () => runtime.types.炸弹,
      getGhostType: () => runtime.types.幽灵怪物,
    };
    // Every player body a hit can come from (one local actor in single player).
    const bodies = () => getLocalActorScope(runtime).actors.filter((owner) => isWorldActorPresent(runtime, owner));
    byType.set(Monster, { world, data, types, settings, effects, bodies });
  }
  return byType.get(Monster);
}

function getMonsterDamagePorts(runtime, Monster, monster, source, explicitCredit = null) {
  const ports = getLocalMonsterDamagePorts(runtime, Monster);
  if (runtime.players?.localIsObserver !== true) return ports;
  const recipients = captureMonsterAudioRecipients(
    runtime,
    source,
    explicitCredit ?? getWorldActorMonsterDamageCredit(runtime, monster, source),
  );
  return {
    ...ports,
    effects: {
      ...ports.effects,
      getPlayAudio(actor, audio) {
        const original = ports.effects.getPlayAudio(actor, audio);
        return function (name) {
          // This is the original HP>0 callback, including zero/negative damage; not a HP diff.
          recordCapturedActorAudioWithRuntime(runtime, recipients, name);
          return Reflect.apply(original, this, [name]);
        };
      },
    },
  };
}

/** Legacy method ingress only; the monster itself remains a shared, unbound entity. */
export function damageLocalMonster(runtime, monster, amount, source, Monster) {
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return withLocalIlluminationInvalidation(runtime, () =>
    damageMonster(
      getLocalActor(runtime),
      monster,
      amount,
      source,
      guardMonsterDamagePorts(
        getMonsterDamagePorts(runtime, Monster, monster, source),
        getWorldActorMonsterDamageCheck(runtime, monster, source),
      ),
    ),
  );
}

/** Owned summoned projectiles are shared monsters, but their native death/loot cleanup must not
 * collect items for the local observer. Their controller validates its captured world first.
 */
export function damageWorldActorProjectile(runtime, actor, monster, amount, source, check) {
  if (!isWorldActor(runtime, actor)) throw new TypeError('Projectile damage requires its world actor');
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return withLocalIlluminationInvalidation(runtime, () =>
    damageMonster(
      actor,
      monster,
      amount,
      source,
      guardMonsterDamagePorts(
        getMonsterDamagePorts(runtime, runtime.types.怪物, monster, source, actor),
        check,
      ),
    ),
  );
}
