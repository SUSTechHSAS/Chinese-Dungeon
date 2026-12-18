import { consumeLocalMonsterMovementStatus } from './monster-status.js';
import { getLocalMonsterGiantPorts } from './monster-giant.js';
import { stepGiant } from '../features/monsters/giant-spatial.js';
import { moveLocalCentipede } from './monster-centipede-movement.js';
import { slideLocalMonsterAcrossIce, settleLocalMonsterStep } from './monster-movement-settlement.js';
import { tryMonsterEscape } from '../features/monsters/fleeing.js';
import { runMonsterMovementTurn } from '../features/monsters/movement-turn.js';
import { isMazeFloor } from '../features/monsters/navigation.js';
import { tryMonsterPotion } from '../features/monsters/potion-use.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers } from './actor-rules.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      roomMap: { get: () => runtime.state.world.房间地图 },
      maze: { get: () => isMazeFloor(runtime.state.world) },
      monsterStatuses: { get: () => runtime.state.world.怪物状态表 },
    });
    localPorts.set(runtime, {
      world,
      game: {
        get status() {
          return runtime.state.game.游戏状态;
        },
        get isCustomLevel() {
          return runtime.state.game.是否是自定义关卡;
        },
      },
      data: {
        get environments() {
          return runtime.data.环境类型;
        },
      },
      view: {
        get animationEnabled() {
          return runtime.state.render.切换动画;
        },
        get iconMap() {
          return runtime.state.render.图标映射;
        },
        get cameraDisplaySize() {
          return runtime.state.render.相机显示边长;
        },
      },
      types: {
        isBombMonster(monster) {
          return monster instanceof runtime.types.炸弹怪物;
        },
        isTrap(item) {
          return item instanceof runtime.types.陷阱基类;
        },
      },
      effects: {
        getLog() {
          return runtime.rules.notifications.添加日志;
        },
        getPlanCellEffects() {
          return runtime.rules.effects.计划显示格子特效;
        },
        getHealthBar(monster) {
          return monster.绘制血条;
        },
      },
      random() {
        return runtime.state.game.prng.call(void 0);
      },
      potion: {
        get world() {
          return world;
        },
        get view() {
          return { cameraDisplaySize: runtime.state.render.相机显示边长 };
        },
        get effects() {
          return {
            getLog() {
              return runtime.rules.notifications.添加日志;
            },
            getPlanCellEffects() {
              return runtime.rules.effects.计划显示格子特效;
            },
            getHealthBar(monster) {
              return monster.绘制血条;
            },
          };
        },
      },
      fleeing: {
        get world() {
          return world;
        },
        get types() {
          return { isTrap: (item) => item instanceof runtime.types.陷阱基类 };
        },
        random() {
          return runtime.state.game.prng.call(void 0);
        },
        get effects() {
          return {
            getLog() {
              return runtime.rules.notifications.添加日志;
            },
          };
        },
        monster: {
          getTargetPath(monster) {
            return monster.计算目标路径;
          },
          getEscapeTarget(monster) {
            return monster.选择逃离目标;
          },
        },
      },
      movement: {
        consumeStatus(actor, monster, status, rate) {
          return consumeLocalMonsterMovementStatus(runtime, actor, monster, status, rate);
        },
        slideOnIce(monster, destination, dx, dy) {
          return slideLocalMonsterAcrossIce(runtime, monster, destination, dx, dy);
        },
        settleStep(monster, oldX, oldY, destination) {
          return settleLocalMonsterStep(runtime, monster, oldX, oldY, destination);
        },
      },
      monster: {
        getTryPotion(monster) {
          return monster.尝试使用药水;
        },
        getTryEscape(monster) {
          return monster.尝试逃跑;
        },
        getEvadeBomb(monster) {
          return monster.寻找并远离危险炸弹;
        },
        getPlanMovement(monster) {
          return monster.规划移动路径;
        },
      },
      // The player a monster is after (another player's body in co-op).
      target: {
        body(actor, monster) {
          if (!hasOtherPlayers(runtime)) return isMonsterActorTargetable(runtime, actor) ? actor : null;
          return resolveMonsterSkillTarget(getLocalMonsterTargetingScope(runtime), monster)?.actor ?? null;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

function selectLocalScope(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Monster movement requires this runtime local actor');
  return getPorts(runtime);
}

export function runLocalMonsterMovementTurn(runtime, actor, monster) {
  const ports = selectLocalScope(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return runMonsterMovementTurn(actor, monster, ports);
}

/** Fear overrides monster-specific chase/attack behavior for this one world action. */
export function runLocalFrightenedMonsterTurn(runtime, actor, monster) {
  const ports = selectLocalScope(runtime, actor);
  const status = ports.world.monsterStatuses.get(monster);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false || status?.类型 !== '恐惧') return;
  // Only the head moves a linked body. Single-cell settlement would detach the other segments.
  const { 巨人部位, 蜈蚣部位, 巨人怪物, 蜈蚣怪物 } = runtime.types;
  if (monster instanceof 巨人部位 || monster instanceof 蜈蚣部位) return;
  if (monster instanceof 巨人怪物 || monster instanceof 蜈蚣怪物) {
    const movement = ports.movement.consumeStatus(actor, monster, status, monster.移动率);
    if (movement.stop || !monster.目标路径?.length || monster.移动距离 <= 0) return;
    if (monster instanceof 巨人怪物)
      return stepGiant(actor, monster, monster.目标路径[0], getLocalMonsterGiantPorts(runtime));
    return moveLocalCentipede(runtime, actor, monster, true);
  }
  return runMonsterMovementTurn(actor, monster, ports, true);
}

export function tryLocalMonsterPotion(runtime, actor, monster) {
  const ports = selectLocalScope(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  return tryMonsterPotion(actor, monster, ports.potion, ports.target.body(actor, monster));
}

export function tryLocalMonsterEscape(runtime, actor, monster) {
  const ports = selectLocalScope(runtime, actor);
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return;
  // Native methods still run in their engine actor scope (notably summoner/archmage escape).
  // Only the geometric origin belongs to the actual target body.
  return tryMonsterEscape(actor, monster, ports.fleeing, ports.target.body(actor, monster));
}
