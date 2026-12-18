import { getActiveEquipment } from './equipment-query.js';
import { assertItemOwner, invokeOwnedItem } from '../items/ownership.js';
import {
  isDamageProtected,
  dodgeDamage,
  healExplosionDamage,
  dodgeWithEquipment,
  reduceDamage,
} from './actor-damage-defense.js';
import { knockBackDamagedActor } from './actor-damage-knockback.js';

function applyHealthLoss(actor, damage, types, effects) {
  effects.getRefreshEquipment(actor).call(void 0);
  const maximumHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  if (actor.attributes.当前生命值 === undefined) actor.attributes.当前生命值 = maximumHealth;
  let health = Math.max(0, actor.attributes.当前生命值 - damage);
  if (health <= 5 && health > 0) {
    const bucket = getActiveEquipment(actor).find((item) => {
      assertItemOwner(actor, item);
      const matches = item instanceof types.emptyBucket;
      assertItemOwner(actor, item);
      return matches;
    });
    if (bucket) {
      const notify = effects.getNotify(actor);
      assertItemOwner(actor, bucket);
      notify.call(
        void 0,
        `${invokeOwnedItem(actor, bucket, effects.getItemName(actor, bucket), [])} 抵挡了伤害，但被摧毁了！`,
        '警告',
      );
      assertItemOwner(actor, bucket);
      const destroy = effects.getDestroyItem(actor);
      assertItemOwner(actor, bucket);
      destroy.call(void 0, bucket.唯一标识, true);
      assertItemOwner(actor, bucket);
      return false;
    }
  }
  if (effects.getGameMode(actor) === '图鉴' && damage > 0) health = Math.max(1, health);
  actor.attributes.当前生命值 = health;
  effects.getUpdateVictory(actor).call(void 0);
  return true;
}

function reportDamage(actor, originalDamage, damage, sourceText, effects) {
  if (damage > 0) {
    effects
      .getFloatingText(actor)
      .call(void 0, `-${damage.toFixed(0)}`, actor.position.x, actor.position.y, '#ff0000');
    effects
      .getLog(actor)
      .call(void 0, `受到了 ${sourceText} 的伤害！损失了 ${damage.toFixed(1)} 点血量！`, '警告');
  } else if (originalDamage > 0) {
    effects.getFloatingText(actor).call(void 0, '格挡', actor.position.x, actor.position.y, '#cccccc');
    effects.getLog(actor).call(void 0, `成功抵挡了来自 ${sourceText} 的攻击！`, '成功');
  }
}

function finishDamage(actor, source, world, types, effects) {
  const down = actor.attributes.当前生命值 <= 0,
    critical = !down && effects.isExtremeMode(actor) && actor.attributes.当前生命值 <= 50;
  if (down) {
    effects.getDeath(actor).call(void 0, source);
  }
  if (world.finishSurvivalChallenge?.(actor, down ? 'down' : critical ? 'critical' : null) === true) return;
  if (critical && world.challengeActive) {
    effects.getRestoreChallengeArea(actor).call(void 0);
    world.challengeActive = false;
    let monument = null;
    for (const row of world.dungeon) {
      for (const cell of row) {
        if (cell.关联物品 instanceof types.challengeMonument && cell.关联物品.自定义数据.get('已激活')) {
          monument = cell.关联物品;
          break;
        }
      }
      if (monument) break;
    }
    if (monument) {
      Reflect.apply(effects.getChallengeReward(actor, monument), monument, [
        monument.自定义数据.get('当前波数'),
      ]);
      monument.自定义数据.set('已激活', false);
    }
    effects.getNotify(actor).call(void 0, '生命垂危，生存挑战结束！', '警告', true);
  }
}

/** Ordered damage phases; state belongs to the actor, local callbacks to its adapter. */
export function damageActor(actor, originalDamage, source, world, types, effects) {
  if (isDamageProtected(actor, source, world, types, effects)) return;
  const sourceText = source instanceof types.monster ? source.类型 : source || '未知来源';
  if (dodgeDamage(actor, sourceText, effects)) return;
  if (healExplosionDamage(actor, originalDamage, source, types, effects)) return;
  if (dodgeWithEquipment(actor, sourceText, types, effects)) return;
  const damage = reduceDamage(actor, originalDamage, source, types, effects);
  // The damage counter is a statistic and victory condition; only the auto-move interruption
  // depends on the setting. It still counts damage a bucket later saves.
  if (damage > 0) {
    const interrupt = effects.canInterruptAutoMove(actor);
    actor.totalDamageTaken += damage;
    if (interrupt) effects.interruptAutoMove(actor);
  }
  if (!applyHealthLoss(actor, damage, types, effects)) return;
  reportDamage(actor, originalDamage, damage, sourceText, effects);
  knockBackDamagedActor(actor, source, world, types, effects);
  finishDamage(actor, source, world, types, effects);
}
