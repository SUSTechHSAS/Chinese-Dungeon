import { addMonsterDropBuffs } from '../features/monsters/drop-buffs.js';
import { getLocalActor } from './actor-directory.js';
import { assertRuleActor } from './actor-rules.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const fusionBuffType = new Proxy(
      {},
      {
        get: (_target, key) => runtime.data.融合Buff类型[key],
      },
    );
    localPorts.set(runtime, {
      types: {
        get weapon() {
          return runtime.types.武器类;
        },
        get armor() {
          return runtime.types.防御装备类;
        },
      },
      data: {
        fusionBuffType,
      },
      random: () => runtime.state.game.prng.call(void 0),
    });
  }
  return localPorts.get(runtime);
}

function requireLocalActor(runtime, actor) {
  assertRuleActor(runtime, actor, 'Monster drop buff generation');
  return getPorts(runtime);
}

/** The credited player's drop buffs; unregistered contexts still cannot invoke this adapter. */
export function addLocalMonsterDropBuffs(runtime, actor, item) {
  return addMonsterDropBuffs(actor, item, requireLocalActor(runtime, actor));
}

export function addLocalPlayerMonsterDropBuffsForRuntime(runtime, item) {
  return addLocalMonsterDropBuffs(runtime, getLocalActor(runtime), item);
}
