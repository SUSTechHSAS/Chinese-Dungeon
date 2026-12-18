import { getLocalMonsterTargetingScope } from './monster-targeting.js';
import { resolveMonsterSkillTarget } from '../features/monsters/skill-target.js';
import { chooseArchmageEscapeTarget } from '../features/monsters/archmage-escape.js';
import { getLocalActor } from './actor-directory.js';
import { getMonsterVisitedRooms } from './monster-exploration.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Archmage escape requires this runtime local actor');
}

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const check = (actor) => requireLocalActor(runtime, actor);
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      world: {
        getDungeonSize(actor) {
          check(actor);
          return runtime.state.world.地牢大小;
        },
        getDungeon(actor) {
          check(actor);
          return runtime.state.world.地牢;
        },
        getRoomMap(actor) {
          check(actor);
          return runtime.state.world.房间地图;
        },
        getVisitedRooms(actor) {
          check(actor);
          return getMonsterVisitedRooms(runtime);
        },
      },
      data: {
        getCellTypes(actor) {
          check(actor);
          return runtime.data.单元格类型;
        },
      },
      geometry: {
        getMoveDirection(actor) {
          check(actor);
          return runtime.rules.geometry.getMoveDirection;
        },
      },
      entities: {
        getPositionValid(actor, monster) {
          check(actor);
          return monster.位置合法;
        },
      },
    });
  }
  return localPorts.get(runtime);
}

export function chooseLocalArchmageEscapeTarget(runtime, actor, monster) {
  const scope = getLocalMonsterTargetingScope(runtime);
  if (actor !== scope.actor) throw new TypeError('Archmage escape requires this runtime local actor');
  const target = resolveMonsterSkillTarget(scope, monster);
  return chooseArchmageEscapeTarget(actor, monster, target, getPorts(runtime));
}
