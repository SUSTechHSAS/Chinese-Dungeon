import { createRuntimeDateNowReader } from './runtime-clock.js';

import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { getLocalActor } from './actor-directory.js';
import { captureMonsterWork } from './monster-work-lifetime.js';
import { getWorldActorMonsterDamageCheck } from './monster-damage-credit.js';
import { guardMonsterDamagePorts } from './monster-damage-guard.js';
import { captureMonsterActorTarget, isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

/** Local adapter for giant footprint, damage and body-part behavior. */
export function getLocalMonsterGiantPorts(runtime, monster, source) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Giant actor does not match runtime');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['monsters', '所有怪物'],
      ['monsterStatuses', '怪物状态表'],
      ['monsterAnimations', '怪物动画状态'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => {
          runtime.state.world[key] = value;
        },
      });
    const data = {};
    for (const [name, key] of [['activeMonsterState', '怪物状态.活跃']]) {
      Object.defineProperty(data, name, {
        get: () =>
          key.includes('.')
            ? key.split('.').reduce((value, part) => value[part], runtime.data)
            : runtime.data[key],
      });
    }
    Object.defineProperties(data, {
      cellTypes: {
        get: () => ({
          wall: runtime.data.单元格类型.墙壁,
          lockedDoor: runtime.data.单元格类型.上锁的门,
          monster: runtime.data.单元格类型.怪物,
          item: runtime.data.单元格类型.物品,
        }),
      },
    });
    Object.defineProperties(data, {
      chineseMode: { get: () => runtime.state.game.中文模式 },
      colorTable: { get: () => runtime.data.颜色表 },
    });
    const types = {};
    for (const [name, key] of [
      ['weapon', '武器类'],
      ['monster', '怪物'],
      ['jar', '罐子'],
      ['altar', '祭坛类'],
      ['runeCircle', '符文圈'],
      ['challengeMonument', '挑战石碑'],
      ['magicCrystal', '魔法水晶'],
      ['portal', '传送门'],
      ['warpGate', '折跃门'],
      ['temporaryWallTimer', '临时墙壁计时器'],
      ['sign', '告示牌'],
      ['checkpoint', '存档点'],
      ['conveyor', '传送带'],
      ['switchPulse', '开关脉冲器'],
      ['statusEffect', '状态效果'],
    ])
      Object.defineProperty(types, name, { get: () => runtime.types[key] });
    const effects = {
      getPath: (selectedActor) => {
        assertActor(selectedActor);
        return (monster, targetX, targetY) => monster.计算路径(targetX, targetY);
      },
      getRestoreBackground: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => monster.恢复背景类型();
      },
      getSaveFootprint: (selectedActor) => {
        assertActor(selectedActor);
        return (monster, x, y) => monster.保存新位置类型(x, y);
      },
      getKnockbackPosition: (selectedActor) => {
        assertActor(selectedActor);
        return (monster, ...args) => monster.计算巨人最大甩飞位置(...args);
      },
      getSkillTarget: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster);
      },
      getProjectilePath: (selectedActor) => {
        assertActor(selectedActor);
        return (...args) => runtime.rules.pathfinding.广度优先搜索路径.call(void 0, ...args);
      },
      getTimeout: (selectedActor) => {
        assertActor(selectedActor);
        return (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay);
      },
      getCellEffect: (selectedActor) => {
        assertActor(selectedActor);
        return (...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
      },
      getPlayerDamage: (selectedActor) => {
        assertActor(selectedActor);
        return (...args) => runtime.rules.combat.伤害玩家.call(void 0, ...args);
      },
      getRandom: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.state.game.prng;
      },
      getNow: (selectedActor) => {
        assertActor(selectedActor);
        return createRuntimeDateNowReader(runtime);
      },
      getHitAnimation: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => monster.触发受击动画();
      },
      getHealthBar: (selectedActor) => {
        assertActor(selectedActor);
        return (monster) => monster.绘制血条();
      },
      getStatusEffectType: (selectedActor) => {
        assertActor(selectedActor);
        return runtime.types.状态效果;
      },
    };
    localPorts.set(runtime, {
      actor,
      world,
      data,
      types,
      effects,
      targeting: {
        resolveBodySource: (selectedActor, source) => {
          assertActor(selectedActor);
          if (source === '玩家') return isMonsterActorTargetable(runtime, actor) ? actor : null;
          if (!source || typeof source !== 'object') return null;
          return (
            getLocalMonsterTargetingScope(runtime).actors.find(
              (body) => isMonsterActorTargetable(runtime, body) && body.position === source,
            ) ?? null
          );
        },
      },
      captureTargetActor: (target) => captureMonsterActorTarget(runtime, target),
      listProjectileTargets: () =>
        getLocalMonsterTargetingScope(runtime).actors.filter((body) =>
          isMonsterActorTargetable(runtime, body),
        ),
    });
  }
  const ports = localPorts.get(runtime);
  if (!monster) return ports;
  return {
    ...guardMonsterDamagePorts(ports, getWorldActorMonsterDamageCheck(runtime, monster, source)),
    isCurrentMonster: captureMonsterWork(runtime, monster),
  };
}
