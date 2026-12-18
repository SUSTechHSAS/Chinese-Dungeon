import { callWeaponPort, invokeWeaponEffect } from '../features/combat/weapon-calls.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';
import { scheduleWorldActorWeaponWork, trackWorldActorWeaponWork } from './world-actor-weapons.js';
import { boundWorldWeaponRange } from './world-actor-targeting.js';

/** The native collector owns resources and pending work; remote presentation stays in the world. */
export function createWorldMagnetScope(runtime, execution) {
  const { scope, lifetime, current } = createWorldActorWeaponWorkflow(runtime, execution);
  const { actor, item, ports } = scope;
  return Object.freeze({
    ...scope,
    isCurrent: current,
    ports: {
      ...ports,
      canStartMagnet() {
        scope.requireAvailable();
        const cost = item.自定义数据.get('能量消耗');
        const range = item.自定义数据.get('吸取范围');
        const initial = callWeaponPort(scope, ports, 'getInitialEnergy');
        return (
          item.堆叠数量 > 0 &&
          Number.isFinite(cost) &&
          cost >= 0 &&
          Number.isFinite(initial) &&
          initial > 0 &&
          Number.isFinite(actor.attributes.当前能量值) &&
          Number.isSafeInteger(range) &&
          range > 0 &&
          range <= boundWorldWeaponRange(runtime, range)
        );
      },
      trackMagnetWork: () => trackWorldActorWeaponWork(item),
      getSetTimeout() {
        scope.check();
        const schedule = lifetime.domains.weapon.getSetTimeout();
        // Unlike ordinary swing timers, this always delivers the callback so it can release
        // its old attributes' lock even after a floor, owner or private-state replacement.
        return (callback, delay) => scheduleWorldActorWeaponWork(item, schedule, callback, delay);
      },
      presentMagnetCollection(collected) {
        scope.check(collected);
        invokeWeaponEffect(
          scope,
          callWeaponPort(scope, ports, 'getCellEffect'),
          [[{ x: collected.x, y: collected.y }]],
          collected,
        );
        invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getDraw'));
        return () => {};
      },
    },
  });
}
