import { attackVampireMonster } from '../features/monsters/vampire.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Local compatibility assembly for the vampire's post-hit recovery rule. */
export function getLocalMonsterVampirePorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const owner = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Vampire actor does not match runtime');
    };
    localPorts.set(runtime, {
      actor,
      effects: {
        getLog: (selectedActor) => {
          owner(selectedActor);
          return runtime.rules.notifications.添加日志;
        },
        getHealthBar: (selectedActor) => {
          owner(selectedActor);
          return (monster) => monster.绘制血条();
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export { attackVampireMonster };
