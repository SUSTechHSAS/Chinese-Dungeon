import { getActiveEquipment } from '../features/player/equipment-query.js';
import { runSwitchPulseMonsterActions } from '../features/monsters/switch-pulse.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { assertRuleActor } from './actor-rules.js';
import { getSwitchActionContext } from './switch-action-context.js';
import { trackPulseMonsterTarget } from './monster-tracking.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';
import { isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { runLocalFrightenedMonsterTurn } from './monster-movement-turn.js';

const localPorts = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Switch-pulse monster actions require this runtime local actor');
  }
}

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      monsterStatuses: { get: () => runtime.state.world.怪物状态表 },
    });
    const ports = {
      actor,
      world,
      runFrightenedMonster: (monster) => runLocalFrightenedMonsterTurn(runtime, actor, monster),
      get data() {
        return { 怪物状态: runtime.data.怪物状态 };
      },
      get types() {
        return runtime.types;
      },
      player: {
        getActiveEquipment(selectedActor) {
          assertRuleActor(runtime, selectedActor, 'Switch-pulse equipment');
          return getActiveEquipment(selectedActor);
        },
      },
      effects: {
        getFastLineCheck(selectedActor) {
          requireLocalActor(runtime, selectedActor);
          return runtime.rules.pathfinding.快速直线检查;
        },
      },
    };
    localPorts.set(runtime, ports);
  }
  const ports = localPorts.get(runtime);
  if (!(runtime.players instanceof ActorDirectory)) return ports;
  const world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    context = getSwitchActionContext(runtime);
  const isCurrent = (monster) =>
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    (!context || context.current()) &&
    monster.当前生命值 > 0 &&
    dungeon[monster.y]?.[monster.x]?.关联怪物 === monster;
  const actors = runtime.players.list();
  // Native movement reads this full route before it can take a step. A previous pulse may
  // have left it null (stealth) or aimed at another body, so the new chase path is not enough.
  const prepareTargetPath = (monster, target) => {
    if (isCurrent(monster)) monster.通向目标路径 = monster.计算目标路径(target.x, target.y);
  };
  if (actors.length === 1 && runtime.players.localIsObserver !== true)
    return { ...ports, isCurrent, prepareTargetPath };
  // Index identities once per pulse batch, then revalidate live ownership before every use.
  // An observer is intentionally absent from this roster, but that must not disable target
  // validation when the server has exactly one real player body.
  const targets = new Map();
  for (const actor of new Set([ports.actor, ...actors])) {
    targets.set(actor.position, { actor, kind: 'body' });
    for (const pet of actor.activePets) targets.set(pet, { actor, kind: 'pet' });
    for (const summon of actor.summons) targets.set(summon, { actor, kind: 'summon' });
  }
  const view = (target) => {
    const selected = targets.get(target);
    if (!selected) return null;
    const { actor, kind } = selected;
    if (!isMonsterActorTargetable(runtime, actor)) return null;
    if (kind === 'body' && actor.position !== target) return null;
    if (kind === 'pet') {
      if (!actor.activePets.includes(target)) return null;
      const Pet = runtime.types.宠物;
      if (
        typeof Pet === 'function' &&
        target instanceof Pet &&
        !isWorldActorPetPresent(runtime, actor, target)
      )
        return null;
    }
    if (kind === 'summon' && !actor.summons.includes(target)) return null;
    return selected;
  };
  const targetCurrent = (target) => !targets.has(target) || view(target) !== null;
  return {
    ...ports,
    isCurrent,
    prepareTargetPath,
    target: {
      current: targetCurrent,
      stealth(target) {
        const selected = view(target);
        return (
          selected?.kind === 'body' &&
          ports.player.getActiveEquipment(selected.actor).some((item) => item instanceof ports.types.潜行靴子)
        );
      },
      hidden(target) {
        const selected = view(target);
        if (!selected) return false;
        if (selected.kind === 'body') return selected.actor.statuses.some((entry) => entry.类型 === '隐身');
        if (selected.kind === 'pet') return selected.actor.petStatuses.get(target)?.类型 === '隐身';
        return world.怪物状态表.get(target)?.类型 === '隐身';
      },
      track(monster, select) {
        const target = select();
        if (target && isCurrent(monster) && targetCurrent(target)) {
          monster.目标 = target;
          if (monster.追踪玩家 === runtime.types.怪物?.prototype.追踪玩家)
            trackPulseMonsterTarget(runtime, monster, target);
          else monster.追踪玩家(ports.actor);
        }
        return target;
      },
    },
  };
}

export function runLocalSwitchPulseMonsterActions(runtime, actor, monsters) {
  requireLocalActor(runtime, actor);
  return runSwitchPulseMonsterActions(actor, monsters, getPorts(runtime));
}
