import { recipeCatalog } from '../features/crafting/recipe-catalog.js';
import { collectRecipeEntries, commitRecipeConsumption } from '../features/crafting/recipe-operations.js';
import { readRecipeList } from '../features/crafting/recipe-knowledge.js';
import { readHostFusion } from '../persistence/host-fusion.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { applyEnchantment } from '../features/enchantments/application.js';
import { getEnchantmentCatalog } from '../features/enchantments/catalog.js';
import { getScrollFinalEnergyCost } from '../features/items/scroll-lifecycle.js';
import {
  assertItemOwner,
  bindItemContext,
  getItemOwner,
  hasItemContextDomains,
  releaseItemContext,
} from '../features/items/ownership.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { findActorItem, unequipActorItem } from './world-actor-items.js';
import { isWorldActorWeaponBusy } from './world-actor-weapons.js';
import {
  worldExplorationBusy,
  worldExplorationKind,
  detachWorldExplorationItem,
} from './world-actor-exploration.js';
import { cancelWorldActorScrolls } from './world-actor-scrolls.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import {
  admitWorldFusionPet,
  peekWorldFusionPetBundle,
  prepareWorldFusionPetRestore,
  restoreWorldFusionPet,
  releaseWorldFusionPet,
} from './world-actor-fusion-pets.js';
import { getWorldActorPet } from './world-actor-pets.js';
import {
  FusionRefusal,
  beginWorldFusionTransaction,
  cloneWorldFusionItem,
  discardWorldFusionItem,
} from './world-actor-fusion-transaction.js';

const states = new WeakMap(),
  sequences = new WeakMap(),
  watched = new WeakSet(),
  restorePlans = new WeakMap();
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const counter = (value) => Number.isSafeInteger(value) && value >= 0;

function current(state) {
  const { runtime, actor } = state;
  return (
    states.get(actor) === state &&
    isWorldActor(runtime, actor) &&
    !runtime.state.network?.联机模式 &&
    actor.inventory === state.inventory &&
    actor.equipment === state.equipment &&
    actor.attributes === state.attributes
  );
}

export function isWorldActorFusionBusy(runtime, actor) {
  const state = states.get(actor);
  return state?.runtime === runtime && state.busy;
}
export function hasWorldActorFusion(runtime, actor) {
  const state = states.get(actor);
  return state?.runtime === runtime && (state.busy || state.items.some(Boolean));
}

export function retireWorldActorFusion(runtime, actor) {
  const state = states.get(actor);
  if (state?.runtime !== runtime) return;
  states.delete(actor);
  for (const item of [...state.items, state.result]) discardWorldFusionItem(runtime, actor, item);
}

/** Return staged materials to the owner's backpack when death interrupts the workbench. */
export function recoverWorldActorFusion(runtime, actor) {
  const state = states.get(actor);
  if (state?.runtime !== runtime) return false;
  if (state.busy) {
    state.recoverOnDown = true;
    return false;
  }
  const items = [...new Set(state.items.filter(Boolean))];
  if (items.some((item) => {
    const existing = actor.inventory.get(item.唯一标识), owner = getItemOwner(item);
    return (existing && existing !== item) || (owner && owner !== actor);
  })) return false;
  states.delete(actor);
  for (const item of items) {
    releaseWorldFusionPet(runtime, actor, item);
    if (!(item.堆叠数量 > 0)) continue;
    actor.inventory.set(item.唯一标识, item);
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  }
  discardWorldFusionItem(runtime, actor, state.result);
  return true;
}

function watchWorldFusion(runtime) {
  if (watched.has(runtime)) return;
  watched.add(runtime);
  const off = runtime.players.onRemove((body) => retireWorldActorFusion(runtime, body));
  runtime.onDispose?.(() => {
    for (const body of runtime.players.list()) retireWorldActorFusion(runtime, body);
    off();
    watched.delete(runtime);
  });
}

function getState(runtime, actor) {
  if (!isWorldActor(runtime, actor) || runtime.state.network?.联机模式) return null;
  let state = states.get(actor);
  if (state && !current(state)) {
    retireWorldActorFusion(runtime, actor);
    state = null;
  }
  if (state) return state;
  const sequence = (sequences.get(runtime) ?? 0) + 1;
  if (!Number.isSafeInteger(sequence)) return null;
  sequences.set(runtime, sequence);
  state = {
    runtime,
    actor,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    sessionId: `fusion:${sequence}`,
    revision: 0,
    items: [null, null, null, null],
    goldQuantities: [0, 0, 0, 0],
    result: null,
    selectedRecipe: null,
    presentation: null,
    recipe: null,
    busy: false,
  };
  states.set(actor, state);
  watchWorldFusion(runtime);
  return state;
}

/** Append records to self.items, and publish fusion verbatim; none of the staged IDs belong to inventory. */
export function viewWorldActorFusion(runtime, actor) {
  const state = getState(runtime, actor);
  if (!state || state.busy) return null;
  const record = (item) => runtime.rules.persistence.序列化物品.call(void 0, item);
  const items = [...state.items.filter(Boolean), ...(state.result ? [state.result] : [])].map(record);
  if (items.some((item) => !item)) throw new TypeError('Cannot serialize fusion item');
  return {
    items,
    fusion: {
      sessionId: state.sessionId,
      revision: state.revision,
      items: state.items.map((item) => (item ? String(item.唯一标识) : null)),
      gold: state.goldQuantities.slice(),
      preview: state.result
        ? { id: String(state.result.唯一标识), recipe: state.recipe.id, note: state.presentation ?? '' }
        : null,
    },
  };
}

/** Live roots for a publisher: reading must not create, retire or advance a workbench session. */
export function peekWorldActorFusion(runtime, actor) {
  const state = states.get(actor);
  if (!state || state.runtime !== runtime) return null;
  if (!current(state)) {
    if (!state.busy && !state.items.some(Boolean) && !state.result) return null;
    throw new TypeError('Fusion state is not stable for publication');
  }
  if (state.busy) throw new TypeError('Fusion state is not stable for publication');
  return {
    items: state.items.filter(Boolean),
    result: state.result,
    fusion: {
      sessionId: state.sessionId,
      revision: state.revision,
      items: state.items.map((item) => (item ? String(item.唯一标识) : null)),
      gold: state.goldQuantities.slice(),
      preview: state.result
        ? { id: String(state.result.唯一标识), recipe: state.recipe.id, note: state.presentation ?? '' }
        : null,
    },
  };
}

const requireFusionCheckpoint = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Fusion checkpoint: ' + message), {
      code: 'CHECKPOINT_FUSION_STATE',
    });
  return value;
};

function checkpointRecipeTables(runtime) {
  const generated = runtime.state.game.已发现的程序生成配方,
    combined = runtime.data.融合配方列表;
  requireFusionCheckpoint(Array.isArray(generated) && Array.isArray(combined), 'recipe tables are missing');
  const statics = combined.filter((recipe) => !generated.includes(recipe));
  return {
    generated,
    combined,
    statics,
    staticData: readRecipeList(statics),
    generatedData: readRecipeList(generated),
  };
}

function checkpointRecipeCapabilities(runtime, actor, state, tables) {
  return {
    actor,
    assertActor(selected) {
      requireFusionCheckpoint(selected === actor && isWorldActor(runtime, actor), 'recipe actor changed');
    },
    fusion: {
      items: state.items,
      goldQuantities: state.goldQuantities,
      selectedRecipe: state.selectedRecipe,
      generatedRecipes: tables.generated,
    },
    types: runtime.types,
    data: { materials: runtime.data.材质, fusionRecipes: tables.combined },
    registry: { constructors: runtime.registry.constructors },
    rules: { buffs: runtime.rules.buffs },
  };
}

function checkpointSelection(state, tables) {
  if (state.selectedRecipe === null) return null;
  if (typeof state.selectedRecipe === 'string') return { kind: 'builtin', id: state.selectedRecipe };
  let index = tables.generated.indexOf(state.selectedRecipe);
  if (index >= 0) return { kind: 'named', source: 'generated', index };
  index = tables.statics.indexOf(state.selectedRecipe);
  requireFusionCheckpoint(index >= 0, 'selected recipe is not an original known source');
  return { kind: 'named', source: 'static', index };
}

function checkpointOutputConstructor(runtime, match) {
  const inputs = match.inputs;
  switch (match.recipe.id) {
    case '命名配方':
      return inputs.输出类构造器;
    case '岩浆淬火':
      return inputs.武器实例.constructor;
    case '药水稀释':
      return inputs.药水实例.constructor;
    case '药水桶融合':
      return runtime.types.药水桶;
    case '铁器生锈':
      return inputs.铁武器实例.constructor;
    case '药水弹融合':
      return runtime.types.药水弹;
    case '药水金币延长':
      return inputs.firstSlotItem.constructor;
    case '磨刀石打磨':
      return inputs.武器实例ForSharpen.constructor;
    case '卷轴附魔融合':
      return inputs.目标物品实例.constructor;
    case '玻璃铁器转化融合':
      return inputs.glassItem.constructor;
    case '木材转化融合':
      return inputs.material.constructor;
    case '装备融合':
      return inputs.item1.constructor;
    case '词条融合':
      return inputs.武器槽实例.constructor;
    default:
      throw new TypeError('Fusion checkpoint recipe descriptor is unsupported');
  }
}

function checkpointRecipeMatch(runtime, actor, state, tables) {
  const recipe = checkpointRecipeCapabilities(runtime, actor, state, tables),
    entries = collectRecipeEntries(recipe, actor),
    items = entries.map((entry) => entry.item);
  const match = items.length
    ? recipeCatalog.findPreviewRecipe(recipe, {
        entries,
        items,
        sortedNames: items.map((item) => item.名称).sort(),
      })
    : null;
  if (!state.result) {
    requireFusionCheckpoint(
      !match && state.recipe === null && state.selectedRecipe === null && state.presentation === null,
      'unselected workbench has an incomplete preview',
    );
    return null;
  }
  requireFusionCheckpoint(
    match && state.recipe === match.recipe && recipeCatalog.findExecutionRecipe(recipe) === match.recipe,
    'preview and original recipe descriptor disagree',
  );
  // The wood rule reads slot zero directly and intentionally accepts any native wood item.
  if (match.recipe.id === '木材转化融合') match.inputs = { ...match.inputs, material: state.items[0] };
  const constructor = checkpointOutputConstructor(runtime, match);
  requireFusionCheckpoint(
    typeof constructor === 'function' && Object.getPrototypeOf(state.result) === constructor.prototype,
    'preview class disagrees with its original recipe',
  );
  if (match.recipe.id === '命名配方')
    requireFusionCheckpoint(
      state.result.堆叠数量 === (match.inputs.配方.输出数量 || 1),
      'named preview quantity changed',
    );
  return match;
}

function checkpointOccupants(runtime) {
  const occupied = new Set(runtime.state.world.所有计时器);
  for (const actor of runtime.players.list())
    for (const item of [
      ...actor.inventory.values(),
      ...actor.equipment.values(),
      ...actor.activePets,
      ...actor.activeScrolls,
    ])
      occupied.add(item);
  for (const row of runtime.state.world.地牢)
    for (const cell of row) if (cell.关联物品) occupied.add(cell.关联物品);
  for (const item of runtime.state.world.所有传送门 ?? []) occupied.add(item);
  for (const monster of runtime.state.world.所有怪物) {
    if (monster.掉落物) occupied.add(monster.掉落物);
    for (const item of monster.偷到的武器列表 ?? []) occupied.add(item);
  }
  return occupied;
}

function checkpointViewDomains(runtime, actor) {
  const domains = requireFusionCheckpoint(
    itemDomainsFor(runtime, actor),
    'preview owner domains are missing',
  );
  return {
    inventory: domains.inventory,
    weapon: domains.weapon,
    armor: domains.armor,
    potion: domains.potion,
  };
}

function validateCheckpointFusionState(
  runtime,
  actor,
  state,
  tables,
  occupied,
  ids,
  { indexed = true } = {},
) {
  requireFusionCheckpoint(
    (indexed ? current(state) : !states.has(actor)) &&
      state.runtime === runtime &&
      state.actor === actor &&
      !state.busy &&
      actor.inventory === state.inventory &&
      actor.equipment === state.equipment &&
      actor.attributes === state.attributes &&
      Array.isArray(state.items) &&
      state.items.length === 4 &&
      Array.isArray(state.goldQuantities) &&
      state.goldQuantities.length === 4 &&
      counter(state.revision),
    'workbench lifetime is busy, expired or incomplete',
  );
  const checkRoot = (item, isPreview) => {
    requireFusionCheckpoint(
      item &&
        typeof item === 'object' &&
        typeof item.唯一标识 === 'symbol' &&
        runtime.types[item.constructor.name] === item.constructor &&
        item.自定义数据 instanceof Map &&
        positive(item.堆叠数量) &&
        !item.isActive &&
        !item.已装备 &&
        !occupied.has(item) &&
        (!getItemOwner(item) || getItemOwner(item) === actor) &&
        !isWorldActorWeaponBusy(item) &&
        !worldExplorationBusy(runtime, item),
      'native workbench root has an active or foreign footprint',
    );
    const id = String(item.唯一标识);
    requireFusionCheckpoint(!ids.has(id), 'workbench root identity is reused');
    ids.add(id);
    if (isPreview) {
      requireFusionCheckpoint(
        !getItemOwner(item) || hasItemContextDomains(item, actor, checkpointViewDomains(runtime, actor)),
        'preview gained an executable item binding',
      );
      if (item instanceof runtime.types.宠物)
        requireFusionCheckpoint(
          !getWorldActorPet(runtime, item) &&
            !item.是否已放置 &&
            Object.values(item.自定义数据.get('装备') ?? {}).every((gear) => gear === null) &&
            Object.values(item.自定义数据.get('装备标识') ?? {}).every((id) => id === null) &&
            Object.keys(item.自定义数据.get('装备记录') ?? {}).length === 0,
          'preview pet is not a detached equipment-free view',
        );
    } else if (indexed && item instanceof runtime.types.宠物)
      requireFusionCheckpoint(
        peekWorldFusionPetBundle(runtime, actor, item),
        'held pet lost its original gear brand',
      );
  };
  for (let index = 0; index < 4; index++) {
    const item = state.items[index],
      gold = state.goldQuantities[index];
    requireFusionCheckpoint(counter(gold), 'gold quantity is invalid');
    if (item === null) requireFusionCheckpoint(gold === 0, 'empty slot retains gold');
    else {
      checkRoot(item, false);
      requireFusionCheckpoint(
        item instanceof runtime.types.金币
          ? positive(gold) &&
              item.堆叠数量 === gold &&
              gold <= runtime.data.最大堆叠数 &&
              gold <= item.最大堆叠数量
          : item.堆叠数量 === 1 && gold === 0,
        'material quantity differs from its original slot',
      );
    }
  }
  if (state.result) {
    checkRoot(state.result, true);
    requireFusionCheckpoint(typeof state.presentation === 'string', 'preview note is incomplete');
  }
  checkpointRecipeMatch(runtime, actor, state, tables);
}

/** Pure stable capture, including empty initialized sessions and a spent allocator with no bodies. */
export function snapshotWorldFusion(runtime) {
  requireFusionCheckpoint(
    !runtime.disposed && !runtime.state.network?.联机模式,
    'snapshot runtime is not live',
  );
  const tables = checkpointRecipeTables(runtime),
    occupied = checkpointOccupants(runtime),
    ids = new Set(),
    records = [],
    roots = new Map();
  for (const actor of runtime.players.list()) {
    const state = states.get(actor);
    if (!state || state.runtime !== runtime) continue;
    validateCheckpointFusionState(runtime, actor, state, tables, occupied, ids);
    const number = Number(/^fusion:([1-9]\d*)$/.exec(state.sessionId)?.[1]);
    requireFusionCheckpoint(
      positive(number) && state.sessionId === `fusion:${number}`,
      'session number is invalid',
    );
    records.push({
      actorId: actor.id,
      number,
      sessionId: state.sessionId,
      revision: state.revision,
      items: state.items.map((item) => (item ? String(item.唯一标识) : null)),
      gold: state.goldQuantities.slice(),
      preview: state.result
        ? { id: String(state.result.唯一标识), recipe: state.recipe.id, note: state.presentation }
        : null,
      selection: checkpointSelection(state, tables),
    });
    roots.set(actor, { items: state.items.filter(Boolean), result: state.result });
  }
  records.sort((left, right) => left.number - right.number);
  return {
    data: readHostFusion({
      version: 1,
      sequence: sequences.get(runtime) ?? 0,
      staticRecipes: tables.staticData,
      records,
    }),
    roots,
  };
}

function fusionItemFingerprint(runtime, item) {
  const record = runtime.rules.persistence.序列化物品.call(void 0, item);
  requireFusionCheckpoint(record && typeof record === 'object', 'native root cannot be serialized');
  return JSON.stringify(record);
}

/** Resolve every saved source before installing any workbench, item owner or held-pet brand. */
export function prepareWorldFusionRestore(runtime, host, saved, { actors, items } = {}) {
  requireFusionCheckpoint(
    runtime.nativeHost === host &&
      host &&
      !host.closed &&
      !runtime.disposed &&
      !runtime.state.network?.联机模式 &&
      actors instanceof Map &&
      items instanceof Map &&
      !sequences.has(runtime) &&
      !runtime.players.list().some((actor) => states.has(actor)),
    'restore authority is not fresh',
  );
  const data = readHostFusion(saved),
    tables = checkpointRecipeTables(runtime),
    occupied = checkpointOccupants(runtime),
    ids = new Set(),
    candidates = [],
    fingerprints = new Map();
  requireFusionCheckpoint(
    JSON.stringify(tables.staticData) === JSON.stringify(data.staticRecipes),
    'static recipe source changed',
  );
  for (const row of data.records) {
    const actor = actors.get(row.actorId);
    requireFusionCheckpoint(
      actor?.id === row.actorId && isWorldActor(runtime, actor),
      'saved body is unresolved',
    );
    const material = row.items.map((id) =>
      id === null ? null : requireFusionCheckpoint(items.get(id), 'saved material is unresolved'),
    );
    const result = row.preview
      ? requireFusionCheckpoint(items.get(row.preview.id), 'saved preview is unresolved')
      : null;
    const selectedRecipe =
      row.selection === null
        ? null
        : row.selection.kind === 'builtin'
          ? row.selection.id
          : requireFusionCheckpoint(
              (row.selection.source === 'generated' ? tables.generated : tables.statics)[row.selection.index],
              'named source index is unresolved',
            );
    const state = {
      runtime,
      actor,
      inventory: actor.inventory,
      equipment: actor.equipment,
      attributes: actor.attributes,
      sessionId: row.sessionId,
      revision: row.revision,
      items: material,
      goldQuantities: row.gold.slice(),
      result,
      selectedRecipe,
      presentation: row.preview?.note ?? null,
      recipe: null,
      busy: false,
    };
    if (row.preview) {
      const recipe = checkpointRecipeCapabilities(runtime, actor, state, tables);
      state.recipe = requireFusionCheckpoint(
        recipeCatalog.findExecutionRecipe(recipe),
        'saved descriptor is unresolved',
      );
      requireFusionCheckpoint(state.recipe.id === row.preview.recipe, 'saved preview descriptor changed');
    }
    for (let index = 0; index < 4; index++)
      if (material[index])
        requireFusionCheckpoint(String(material[index].唯一标识) === row.items[index], 'material ID changed');
    if (result) requireFusionCheckpoint(String(result.唯一标识) === row.preview.id, 'preview ID changed');
    validateCheckpointFusionState(runtime, actor, state, tables, occupied, ids, { indexed: false });
    const petPlans = material
      .filter((item) => item instanceof runtime.types.宠物)
      .map((pet) => ({ pet, token: prepareWorldFusionPetRestore(runtime, actor, pet) }));
    for (const item of [...material.filter(Boolean), ...(result ? [result] : [])])
      fingerprints.set(item, {
        id: String(item.唯一标识),
        owner: getItemOwner(item),
        data: fusionItemFingerprint(runtime, item),
      });
    candidates.push({ state, actorId: row.actorId, petPlans });
  }
  const token = Object.freeze({});
  restorePlans.set(token, {
    runtime,
    host,
    data,
    actors,
    items,
    candidates,
    fingerprints,
    state: runtime.state,
    world: runtime.state.world,
    dungeon: runtime.state.world.地牢,
    directory: runtime.players,
    actorEntries: [...actors],
    bodies: runtime.players.list(),
    types: runtime.types,
    registry: runtime.registry,
    constructors: runtime.registry.constructors,
    rules: runtime.rules,
    buffs: runtime.rules.buffs,
    materials: runtime.data.材质,
    tables,
    staticKey: JSON.stringify(tables.staticData),
    generatedKey: JSON.stringify(tables.generatedData),
  });
  return token;
}

/** Install original sessions and descriptors without re-previewing, re-collecting or drawing RNG. */
export function restoreWorldFusion(runtime, host, token) {
  const plan = restorePlans.get(token);
  requireFusionCheckpoint(
    plan &&
      plan.runtime === runtime &&
      plan.host === host &&
      runtime.nativeHost === host &&
      !host.closed &&
      !runtime.disposed &&
      !runtime.state.network?.联机模式 &&
      runtime.state === plan.state &&
      runtime.state.world === plan.world &&
      plan.world.地牢 === plan.dungeon &&
      runtime.players === plan.directory &&
      !sequences.has(runtime) &&
      runtime.types === plan.types &&
      runtime.registry === plan.registry &&
      runtime.registry.constructors === plan.constructors &&
      runtime.rules === plan.rules &&
      runtime.rules.buffs === plan.buffs &&
      runtime.data.材质 === plan.materials &&
      plan.actors.size === plan.actorEntries.length &&
      plan.actorEntries.every(([id, actor]) => plan.actors.get(id) === actor && actor.id === id) &&
      runtime.players.list().length === plan.bodies.length &&
      runtime.players.list().every((actor) => plan.bodies.includes(actor)) &&
      !runtime.players.list().some((actor) => states.has(actor)),
    'restore token expired or authority was already initialized',
  );
  const tables = checkpointRecipeTables(runtime),
    occupied = checkpointOccupants(runtime),
    ids = new Set();
  requireFusionCheckpoint(
    tables.combined === plan.tables.combined &&
      tables.generated === plan.tables.generated &&
      tables.statics.length === plan.tables.statics.length &&
      tables.statics.every((recipe, index) => recipe === plan.tables.statics[index]) &&
      JSON.stringify(tables.staticData) === plan.staticKey &&
      JSON.stringify(tables.generatedData) === plan.generatedKey,
    'prepared recipe tables changed',
  );
  for (const { state, actorId, petPlans } of plan.candidates) {
    requireFusionCheckpoint(
      state.actor.id === actorId &&
        plan.actors.get(actorId) === state.actor &&
        runtime.players.has(actorId) &&
        runtime.players.require(actorId) === state.actor,
      'prepared body map changed',
    );
    validateCheckpointFusionState(runtime, state.actor, state, tables, occupied, ids, { indexed: false });
    for (const { token: petToken } of petPlans)
      requireFusionCheckpoint(petToken.current(), 'prepared held pet changed');
  }
  for (const [item, fingerprint] of plan.fingerprints)
    requireFusionCheckpoint(
      String(item.唯一标识) === fingerprint.id &&
        plan.items.get(fingerprint.id) === item &&
        getItemOwner(item) === fingerprint.owner &&
        fusionItemFingerprint(runtime, item) === fingerprint.data,
      'prepared native material graph changed',
    );
  // All graph/recipe checks precede installation. No gameplay action, collection hook, preview or
  // random provider is invoked; candidate disposal handles an unexpected installation failure.
  for (const { state, petPlans } of plan.candidates) {
    for (const { token: petToken } of petPlans) restoreWorldFusionPet(runtime, state.actor, petToken);
    if (state.result && !getItemOwner(state.result))
      bindItemContext(state.result, state.actor, checkpointViewDomains(runtime, state.actor));
  }
  sequences.set(runtime, plan.data.sequence);
  for (const { state } of plan.candidates) states.set(state.actor, state);
  if (plan.candidates.length) watchWorldFusion(runtime);
  restorePlans.delete(token);
  return true;
}

function capabilities(runtime, actor, state, transaction) {
  const check = (selected) => {
    if (selected !== actor) throw new FusionRefusal('WRONG_ACTOR');
    transaction.check();
  };
  return {
    actor,
    assertActor: check,
    fusion: Object.defineProperty(state, 'generatedRecipes', {
      configurable: true,
      get: () => runtime.state.game.已发现的程序生成配方,
    }),
    types: runtime.types,
    data: {
      materials: runtime.data.材质,
      fusionRecipes: runtime.data.融合配方列表,
      fusionBuffTypes: runtime.data.融合Buff类型,
    },
    registry: { constructors: runtime.registry.constructors },
    random: { prng: runtime.state.game.prng },
    now: () => (runtime.platform.window?.Date ?? Date).now(),
    rules: {
      buffs: runtime.rules.buffs,
      cloning: {
        克隆物品: (item) => {
          transaction.check();
          const clone = cloneWorldFusionItem(runtime, actor, item, transaction.created);
          transaction.check();
          return clone;
        },
      },
    },
  };
}

function preview(runtime, actor, state, transaction) {
  state.result = null;
  state.selectedRecipe = null;
  state.recipe = null;
  state.presentation = null;
  const recipe = capabilities(runtime, actor, state, transaction);
  const entries = collectRecipeEntries(recipe, actor),
    items = entries.map((entry) => entry.item);
  if (items.length) {
    const match = recipeCatalog.findPreviewRecipe(recipe, {
      entries,
      items,
      sortedNames: items.map((item) => item.名称).sort(),
    });
    if (match) {
      const presentation = match.recipe.preview(recipe, match.inputs);
      transaction.check();
      state.recipe = match.recipe;
      if (state.result) transaction.created.add(state.result);
      state.presentation =
        presentation?.rustIncrease !== undefined
          ? `锈蚀度 +${presentation.rustIncrease}`
          : presentation?.enchantment !== undefined
            ? `将被附魔: ${presentation.enchantment} (${presentation.scroll.品质}级)`
            : '';
    }
  }
}

function stage(runtime, actor, state, request, transaction) {
  const item = findActorItem(actor, request.id);
  if (
    !item ||
    item.是否隐藏 ||
    item.是否正常物品 === false ||
    !positive(item.堆叠数量) ||
    !item.能否拾起 ||
    runtime.types[item.constructor.name] !== item.constructor
  )
    throw new FusionRefusal('INVALID_ITEM');
  assertItemOwner(actor, item);
  const pet = item instanceof runtime.types.宠物;
  if (
    item.isActive ||
    actor.activeScrolls.has(item) ||
    isWorldActorWeaponBusy(item) ||
    worldExplorationBusy(runtime, item)
  )
    throw new FusionRefusal('ITEM_BUSY');
  const gold = item instanceof runtime.types.金币;
  const slot = gold
    ? state.items.findIndex(
        (value, index) =>
          value === null ||
          (value instanceof runtime.types.金币 && state.goldQuantities[index] < runtime.data.最大堆叠数),
      )
    : state.items.indexOf(null);
  if (slot < 0) throw new FusionRefusal('FUSION_FULL');
  if (item.堆叠数量 === 1 && item.已装备 && !unequipActorItem(runtime, actor, item).unequipped)
    throw new FusionRefusal('ITEM_BUSY');
  // A native carried pet is one material with an exact hidden equipment graph. The gear remains
  // owned in this backpack; the private workbench brand suspends pet execution, not its growth.
  if (pet && !admitWorldFusionPet(runtime, actor, item)) throw new FusionRefusal('INVALID_PET_BUNDLE');
  transaction.check();
  if (gold && state.items[slot]) {
    item.堆叠数量--;
    state.items[slot].堆叠数量++;
    state.goldQuantities[slot]++;
  } else {
    const single = item.堆叠数量 === 1;
    const material = single ? item : cloneWorldFusionItem(runtime, actor, item, transaction.created);
    if (!single) item.堆叠数量--;
    material.堆叠数量 = 1;
    material.isActive = false;
    material.已装备 = false;
    material.装备槽位 = null;
    state.items[slot] = material;
    if (gold) state.goldQuantities[slot] = 1;
    if (single) {
      actor.inventory.delete(item.唯一标识);
      cancelWorldActorScrolls(runtime, actor, item);
      if (worldExplorationKind(runtime, item)) detachWorldExplorationItem(runtime, actor, item, true);
    }
  }
  if (item.堆叠数量 === 0) actor.inventory.delete(item.唯一标识);
  transaction.check();
}

function execute(runtime, actor, state, transaction) {
  if (!state.result || !state.recipe) throw new FusionRefusal('NO_RECIPE');
  const recipe = capabilities(runtime, actor, state, transaction);
  const selected = recipeCatalog.findExecutionRecipe(recipe);
  if (selected !== state.recipe) throw new FusionRefusal('STALE_RECIPE');
  const notify = (_actor, message, level) => transaction.notifications.push({ message, level });
  const pay = (_actor, cost) => {
    transaction.check();
    if (!Number.isFinite(cost) || cost < 0) throw new FusionRefusal('INVALID_ENERGY_COST');
    const result = spendEnergy(actor, cost, false, {
      getInfiniteEnergy: () =>
        (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
        runtime.state.editor.调试无限能量,
      getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
      getRefreshEquipment: () => () => {},
      getNotify: () => () => {},
    });
    transaction.check();
    return result;
  };
  const ports = {
    assertActor: recipe.assertActor,
    spendEnergy: pay,
    refundEnergy: () => {},
    notify,
    log: () => {},
    collectItem: (_actor, item) => transaction.collect(item),
    destroyItem: (_actor, id) => transaction.queueDestroy(id),
    removeFusionSlot: (_actor, index) => transaction.take(index),
    placeItem: () => {
      throw new FusionRefusal('CAPACITY_OR_COLLECTION');
    },
    enchantScroll: (_actor, scroll, item) => {
      const definition = getEnchantmentCatalog(scroll).get(scroll.当前附魔效果名);
      if (!definition || scroll.附魔效果 !== scroll[definition.id] || !positive(scroll.可用次数))
        return false;
      return applyEnchantment(scroll, item, definition.id, definition.allowedTypes, () => {}, {
        check: transaction.check,
        consume: () =>
          !runtime.state.world.当前天气效果.includes('诡魅') && pay(actor, getScrollFinalEnergyCost(scroll)),
      });
    },
  };
  const operation = {
    actor,
    ports,
    originalFusionSlotItems: state.items.slice(),
    consumedItemSymbols: new Set(),
    consumedGoldQuantities: [0, 0, 0, 0],
  };
  if (!selected.execute(recipe, operation)) throw new FusionRefusal('RECIPE_REFUSED');
  // A scroll with remaining native uses remains in its material slot, not silently consumed.
  if (selected.id === '卷轴附魔融合') {
    const scroll = operation.originalFusionSlotItems.find((item) => item instanceof runtime.types.附魔卷轴);
    if (scroll?.可用次数 > 0) operation.consumedItemSymbols.delete(scroll.唯一标识);
  }
  commitRecipeConsumption(recipe, operation);
  transaction.finalize();
}

/** Original intents plus a host-issued workbench token/revision; seq deduplication is still the server's job. */
export function performWorldActorFusion(runtime, actor, kind, request) {
  const state = getState(runtime, actor);
  if (
    !state ||
    state.busy ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 > 0 ||
    actor.isGrappling ||
    actor.isTeleporting ||
    actor.isPlacingObstacle
  )
    return { used: false, code: 'ACTOR_BUSY' };
  if (
    !request ||
    request.sessionId !== state.sessionId ||
    request.revision !== state.revision ||
    !counter(state.revision + 1)
  )
    return { used: false, code: 'STALE_FUSION' };
  if (
    !['add', 'remove', 'execute'].includes(kind) ||
    (kind === 'add' && typeof request.id !== 'string') ||
    (kind === 'remove' && request.all !== true && (!counter(request.index) || request.index >= 4))
  )
    return { used: false, code: 'INVALID_ACTION' };
  state.busy = true;
  const oldPreview = {
    result: state.result,
    recipe: state.recipe,
    selectedRecipe: state.selectedRecipe,
    presentation: state.presentation,
  };
  let transaction,
    completed = false;
  try {
    transaction = beginWorldFusionTransaction(runtime, actor, state, () => current(state));
    if (kind === 'add') stage(runtime, actor, state, request, transaction);
    else if (kind === 'remove') {
      const slots = request.all === true ? [0, 1, 2, 3] : [request.index];
      if (!slots.some((index) => state.items[index])) throw new FusionRefusal('EMPTY_SLOT');
      for (const index of slots) transaction.take(index);
    } else execute(runtime, actor, state, transaction);
    preview(runtime, actor, state, transaction);
    transaction.check();
    state.revision++;
    completed = true;
    if (oldPreview.result && oldPreview.result !== state.result)
      discardWorldFusionItem(runtime, actor, oldPreview.result);
    return { used: true, sessionId: state.sessionId, revision: state.revision };
  } catch (error) {
    if (transaction?.rollback()) Object.assign(state, oldPreview);
    if (error instanceof FusionRefusal) return { used: false, code: error.code };
    throw error;
  } finally {
    transaction?.cleanup();
    state.busy = false;
    if (state.recoverOnDown || !(actor.attributes.当前生命值 > 0)) recoverWorldActorFusion(runtime, actor);
    // A refused recipe still owns its original error notification. Rollback must
    // suppress speculative success messages, not hide the reason a click failed.
    const notices = current(state) ? (transaction?.notifications ?? []) : [];
    for (const message of notices.filter((notice) => completed || notice.level === '错误')) {
      try {
        runtime.events?.emit?.('actor:notification', { id: actor.id, ...message });
      } catch (error) {
        runtime.platform.console?.warn?.('Fusion observer failed', error);
      }
    }
  }
}

/** Trusted in-process crafting callers still carry an explicit owner; wire callers use versioned APIs. */
export function createWorldActorFusionCapabilities(runtime, actor) {
  const run = (selected, kind, data) => {
    if (selected !== actor) return false;
    const state = getState(runtime, actor);
    return state
      ? performWorldActorFusion(runtime, actor, kind, {
          sessionId: state.sessionId,
          revision: state.revision,
          ...data,
        })
      : false;
  };
  const view = (selected) => (selected === actor ? viewWorldActorFusion(runtime, actor) : false);
  return {
    addToFusion: (selected, item) =>
      selected.inventory.get(item?.唯一标识) === item && run(selected, 'add', { id: String(item.唯一标识) }),
    removeFromFusion: (selected, index) => run(selected, 'remove', { index }),
    executeFusion: (selected) => run(selected, 'execute', {}),
    clearFusion: (selected) => run(selected, 'remove', { all: true }),
    checkFusionRecipe: view,
    updateFusionWindow: view,
  };
}
