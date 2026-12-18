import { evadeDangerousMonsterBomb } from '../features/monsters/bomb-evasion.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const assertActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Monster bomb evasion actor does not match runtime');
    };
    localPorts.set(runtime, {
      actor,
      world: {
        getTimers(selectedActor) {
          assertActor(selectedActor);
          return runtime.state.world.所有计时器;
        },
      },
      effects: {
        isBomb(selectedActor, timer) {
          assertActor(selectedActor);
          return timer instanceof runtime.types.炸弹;
        },
        getBombSource(selectedActor, timer) {
          assertActor(selectedActor);
          return timer.自定义数据.get('来源');
        },
        getExplosionRadius(selectedActor, timer) {
          assertActor(selectedActor);
          return timer.自定义数据.get('爆炸范围');
        },
        getEscapeTarget(selectedActor, monster) {
          assertActor(selectedActor);
          return monster.选择逃离目标;
        },
        getPath(selectedActor, monster) {
          assertActor(selectedActor);
          return monster.计算路径;
        },
        getLog(selectedActor) {
          assertActor(selectedActor);
          return runtime.rules.notifications.添加日志;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

/** Local compatibility entry; no remote monster or player capabilities are registered here. */
export function evadeLocalMonsterBomb(runtime, actor, monster) {
  const ports = getPorts(runtime);
  if (actor !== ports.actor) throw new TypeError('Monster bomb evasion actor does not match runtime');
  return evadeDangerousMonsterBomb(actor, monster, ports);
}
