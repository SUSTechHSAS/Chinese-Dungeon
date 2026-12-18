import { isWorldActor } from './actor-rules.js';
import { useMagnet } from '../features/combat/magnet.js';
import { createWorldMagnetScope } from './world-actor-magnet.js';

export function useMagnetWithScope(runtime, scope, targets, user) {
  return useMagnet(
    isWorldActor(runtime, scope.actor) ? createWorldMagnetScope(runtime, scope) : scope,
    targets,
    user,
  );
}
