import { consumeMonsterMovementStatus } from '../features/monsters/status-movement.js';
import { getLocalActor } from './actor-directory.js';
import { shouldTickWorldSurvivalMonster } from './world-survival-stone.js';

const localPorts = new WeakMap();

/** Private local compatibility capabilities; explicit status owners supply their own instead. */
export function getLocalMonsterStatusPorts(runtime) {
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      world: {
        get weather() {
          return runtime.state.world.当前天气效果;
        },
      },
      effects: {
        getDamage: (_actor, monster) => monster.受伤,
        getFearOrigin: (actor) => actor.position,
        getEscapeTarget: (_actor, monster) => monster.选择逃离目标,
        getPath: (_actor, monster) => monster.计算路径,
        getRandomMovement: (_actor, monster) => monster.随机移动,
        getHealthBar: (_actor, monster) => monster.绘制血条,
      },
    });
  }
  return localPorts.get(runtime);
}

export function consumeLocalMonsterMovementStatus(runtime, actor, monster, status, movementRate) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Monster status movement requires this runtime local actor');
  if (shouldTickWorldSurvivalMonster(runtime, monster) === false) return { movementRate, stop: true };
  return consumeMonsterMovementStatus(monster, status, movementRate, () => ({
    actor,
    ports: getLocalMonsterStatusPorts(runtime),
  }));
}
