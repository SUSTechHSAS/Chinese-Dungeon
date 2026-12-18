import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import { buildLocalFloorModel } from './floor-model.js';
import { canStep } from '../core/floor-model.js';
import { selectAdjacentRescueTarget } from '../features/network/rescue-target.js';

const refused = (code) => ({ used: false, code });

/** A bare native interact chooses a real downed body; no client target, health or fee is read. */
export function requestWorldActorRescue(runtime, actor, { isDowned, revive, allowSameCell }) {
  if (
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor) ||
    !isWorldActorPresent(runtime, actor) ||
    !Number.isFinite(actor.attributes.当前生命值) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    isDowned(actor)
  )
    return refused('INVALID_ACTOR');
  const candidates = runtime.players.list(),
    options = {
      exceptId: actor.id,
      allowSameCell,
      eligible: (candidate) =>
        isWorldActor(runtime, candidate) && isWorldActorPresent(runtime, candidate) && isDowned(candidate),
      getPosition: (candidate) => candidate.position,
    };
  if (!selectAdjacentRescueTarget(actor.position, candidates, options)) return null;
  if (runtime.state.game.自定义游戏设置?.极限模式 === true) return refused('RESCUE_HARDCORE');
  // Build at most once, and only for an actual rescue contact. Rendering never builds this model.
  const world = runtime.state.world,
    model = buildLocalFloorModel(runtime),
    switches = { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 };
  const target = selectAdjacentRescueTarget(actor.position, candidates, {
    ...options,
    canReach: (_candidate, position) =>
      Boolean(world.地牢[actor.position.y]?.[actor.position.x] && world.地牢[position.y]?.[position.x]) &&
      canStep(model, switches, actor.position.x, actor.position.y, position.x, position.y),
  });
  if (!target) return refused('RESCUE_BLOCKED');
  const health = runtime.state.game.自定义全局设置.初始生命值;
  if (!Number.isFinite(health) || !(health > 0)) return refused('INVALID_RESCUE_HEALTH');
  return revive(target, health)
    ? { used: true, revived: true, targetId: target.id }
    : refused('RESCUE_REJECTED');
}
