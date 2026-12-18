import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import {
  captureMonsterActorTarget,
  captureMonsterActorPresence,
  isMonsterActorTargetable,
} from './monster-target-lifecycle.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { listMonsterAreaTargets, captureMonsterAreaPet } from './monster-area-targets.js';
import { resolvePetCombatContext } from './pet-combat.js';
import { calculateThroneKnockback } from '../features/monsters/throne-guardian-skill-movement.js';
import { triggerThroneMeteorBomb } from './item-bomb.js';

/** Only a previously qualified living throne source can acquire these restricted area ports.
 * No inventory, reward, final-source replacement or trophy capability is exposed here.
 */
export function createNativeThroneAreaPorts(runtime, actor, monster, lease, available) {
  lease.assert();
  const checkActor = (selected) => {
    lease.assert();
    if (selected !== actor) throw new TypeError('Throne area bridge changed its captured actor');
  };
  const world = {};
  for (const name of ['地牢', '地牢大小', '当前层数'])
    Object.defineProperty(world, name, {
      enumerable: true,
      get() {
        lease.assert();
        return runtime.state.world[name];
      },
    });
  const applyDamage = function (damage, source, victim) {
    lease.assert();
    if (source !== monster || !isMonsterActorTargetable(runtime, victim)) return false;
    // A victim's death is expected. Only the independent source lease can cancel the area.
    return Reflect.apply(runtime.rules.combat.伤害玩家, this, [damage, source, victim]);
  };
  return {
    actor,
    world,
    target: {
      captureSource: () => lease.current,
      captureActor: (victim) => captureMonsterActorTarget(runtime, victim),
      captureActorPresence: (victim) => captureMonsterActorPresence(runtime, victim),
      capturePet: (owner, pet) => captureMonsterAreaPet(runtime, owner, pet),
      listAreaTargets(selected) {
        checkActor(selected);
        return listMonsterAreaTargets(runtime);
      },
      resolve(selected, source) {
        checkActor(selected);
        if (source !== monster) throw new TypeError('Throne area changed its qualified source');
        return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster);
      },
    },
    scheduler: { setTimeout: (callback, delay, ...args) => lease.schedule(callback, delay, ...args) },
    pathfinding: {
      获取直线路径(...args) {
        lease.assert();
        return Reflect.apply(runtime.rules.pathfinding.获取直线路径, undefined, args);
      },
    },
    random: {
      prng() {
        lease.assert();
        return runtime.state.game.prng();
      },
    },
    data: { 单元格类型: runtime.data.单元格类型 },
    types: { 挑战石碑: runtime.types.挑战石碑, 炸弹: runtime.types.炸弹 },
    placement: {
      位置是否可用(...args) {
        lease.assert();
        return available(...args);
      },
    },
    display: {
      计划显示格子特效(...args) {
        lease.assert();
        return Reflect.apply(runtime.rules.effects.计划显示格子特效, undefined, args);
      },
    },
    notifications: {
      添加日志(...args) {
        lease.assert();
        return runtime.rules.notifications.添加日志(...args);
      },
      显示通知(...args) {
        lease.assert();
        return runtime.rules.notifications.显示通知(...args);
      },
    },
    effects: {
      triggerMeteor: (bomb) => triggerThroneMeteorBomb(runtime, actor, bomb, lease),
      getPlayerDamage(selected) {
        checkActor(selected);
        return applyDamage;
      },
      getPlayerLanding(selected) {
        checkActor(selected);
        return function (...args) {
          lease.assert();
          if (!isMonsterActorTargetable(runtime, args[4])) return false;
          return Reflect.apply(runtime.rules.turns.处理玩家着陆效果, this, args);
        };
      },
      getDamagePet(owner, pet) {
        lease.assert();
        const scope = resolvePetCombatContext(pet, runtime);
        const ownerPresent = captureMonsterActorPresence(runtime, owner);
        if (!ownerPresent() || !isWorldActorPetPresent(runtime, owner, pet) || scope.actor !== owner)
          throw new TypeError('Throne area pet has no current matching owner');
        return function (damage) {
          lease.assert();
          const current = resolvePetCombatContext(pet, runtime);
          if (
            this !== pet ||
            !ownerPresent() ||
            !isWorldActorPetPresent(runtime, owner, pet) ||
            current.actor !== owner ||
            current.ports !== scope.ports
          )
            throw new TypeError('Throne area pet changed its captured combat domain');
          return Reflect.apply(scope.ports.effects.getDamagePet(owner, pet), pet, [damage]);
        };
      },
      notifyKnockback(selected, victim) {
        checkActor(selected);
        if (isMonsterActorTargetable(runtime, victim))
          runtime.events.emit('actor:notification', {
            id: victim.id,
            content: '你被强大的冲击波猛烈推开！',
            type: '警告',
          });
      },
    },
    player: {
      setPosition(selected, victim, x, y) {
        checkActor(selected);
        if (!isMonsterActorTargetable(runtime, victim)) return false;
        victim.position.x = x;
        victim.position.y = y;
        return true;
      },
      calculateKnockback(selected, victim, x, y, dx, dy) {
        checkActor(selected);
        return calculateThroneKnockback(
          victim,
          monster,
          {
            world,
            movement: {
              检查移动可行性(fromX, fromY, toX, toY) {
                lease.assert();
                if (
                  runtime.players
                    .list()
                    .some(
                      (body) =>
                        body !== victim &&
                        isWorldActorPresent(runtime, body) &&
                        body.position.x === toX &&
                        body.position.y === toY,
                    )
                )
                  return false;
                return runtime.rules.movement.检查移动可行性(fromX, fromY, toX, toY);
              },
            },
          },
          x,
          y,
          dx,
          dy,
        );
      },
    },
    camera: {
      更新视口() {
        lease.assert();
        return runtime.rules.camera.更新视口();
      },
    },
    renderer: {
      绘制() {
        lease.assert();
        return runtime.rules.renderer.绘制();
      },
    },
  };
}
