import { enableDeveloperMode } from '../features/debug/developer-mode.js';
import { getLocalActor } from './actor-directory.js';
import { isTitleDeveloperUnlocked } from './title-developer.js';

export function enableDeveloperModeForActor(runtime, actor) {
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Developer console only has the current runtime local-player capability');
  // db() can only grant a tool after the title menu has already unlocked the mode.
  if (
    !isTitleDeveloperUnlocked(runtime) ||
    runtime.state.game.开发者模式 !== true ||
    runtime.state.network?.联机模式
  )
    return false;
  return enableDeveloperMode(actor, {
    effects: {
      getCollectItem(selectedActor) {
        if (selectedActor !== actor)
          throw new TypeError('Developer console only has the current runtime local-player capability');
        const collectItem = runtime.rules.inventory.尝试收集物品;
        const receiver = runtime.compat?.thisValue?.(undefined) ?? runtime.platform?.window;
        return (item, direct, collectionActor) => {
          if (collectionActor !== actor)
            throw new TypeError('Developer console only has the current runtime local-player capability');
          return Reflect.apply(collectItem, receiver, [item, direct, collectionActor]);
        };
      },
    },
    get types() {
      return runtime.types;
    },
    set developerMode(value) {
      runtime.state.game.开发者模式 = value;
    },
  });
}

export function enableLocalDeveloperMode(runtime) {
  return enableDeveloperModeForActor(runtime, getLocalActor(runtime));
}
