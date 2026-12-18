import { cloneHostData } from '../features/network/host-state-data.js';
import { readRecipeList } from '../features/crafting/recipe-knowledge.js';
import {
  quenching,
  dilution,
  potionBucket,
  rusting,
  potionBomb,
  potionExtension,
} from '../features/crafting/recipe-containers.js';
import { sharpening, enchanting, equipmentMerge, buffFusion } from '../features/crafting/recipe-equipment.js';
import { glassToIron, woodConversion } from '../features/crafting/recipe-materials.js';

const limits = Object.freeze({ maxNodes: 300000, maxDepth: 24, maxBytes: 8 * 1024 * 1024 });
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, keys) =>
  object(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const text = (value, maximum = 256, empty = false) =>
  typeof value === 'string' && (empty || value.length > 0) && value.length <= maximum;
const itemId = (value) => text(value) && value.startsWith('Symbol(') && value.endsWith(')');
const array = (value, length, test) => Array.isArray(value) && value.length === length && value.every(test);
const petTypes = new Set(['宠物', '马', '熊猫', '火蜥蜴', '水母', '小书魔']);
const builtinRecipes = [
  sharpening,
  enchanting,
  equipmentMerge,
  buffFusion,
  quenching,
  dilution,
  potionBucket,
  rusting,
  potionBomb,
  potionExtension,
  glassToIron,
  woodConversion,
];
const check = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: fusion ' + message), {
      code: 'CHECKPOINT_FUSION_DATA',
    });
};
const recordKey = (value) => {
  if (Array.isArray(value)) return '[' + value.map(recordKey).join(',') + ']';
  if (object(value))
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + recordKey(value[key]))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
};

function selection(value) {
  if (value === null) return true;
  if (shape(value, ['kind', 'id']) && value.kind === 'builtin')
    return builtinRecipes.some((recipe) => recipe.id === value.id);
  return (
    shape(value, ['kind', 'source', 'index']) &&
    value.kind === 'named' &&
    ['static', 'generated'].includes(value.source) &&
    counter(value.index) &&
    value.index < 4096
  );
}

/** Bounded, inert session identities and recipe data. No item or recipe callback is constructed. */
export function readHostFusion(saved) {
  let data;
  try {
    data = cloneHostData(saved, limits);
  } catch {
    check(false, 'is not a bounded plain-data tree');
  }
  check(
    shape(data, ['version', 'sequence', 'records', 'staticRecipes']) &&
      data.version === 1 &&
      counter(data.sequence) &&
      Array.isArray(data.records) &&
      data.records.length <= 65,
    'allocator or session table is invalid',
  );
  try {
    readRecipeList(data.staticRecipes);
  } catch {
    check(false, 'static recipes are not bounded original recipe data');
  }
  const actors = new Set(),
    numbers = new Set(),
    roots = new Set();
  for (const record of data.records) {
    check(
      shape(record, [
        'actorId',
        'number',
        'sessionId',
        'revision',
        'items',
        'gold',
        'preview',
        'selection',
      ]) &&
        text(record.actorId) &&
        record.actorId.trim().length > 0 &&
        counter(record.number) &&
        record.number > 0 &&
        record.number <= data.sequence &&
        record.sessionId === `fusion:${record.number}` &&
        counter(record.revision) &&
        record.revision < Number.MAX_SAFE_INTEGER &&
        array(record.items, 4, (id) => id === null || itemId(id)) &&
        array(record.gold, 4, counter) &&
        selection(record.selection) &&
        !actors.has(record.actorId) &&
        !numbers.has(record.number),
      'session identity, counter or slot table is invalid',
    );
    actors.add(record.actorId);
    numbers.add(record.number);
    for (let index = 0; index < 4; index++) {
      const id = record.items[index];
      check(id !== null || record.gold[index] === 0, 'an empty slot has gold');
      if (id === null) continue;
      check(!roots.has(id), 'a material or preview has more than one root');
      roots.add(id);
    }
    check(
      record.preview === null ||
        (shape(record.preview, ['id', 'recipe', 'note']) &&
          itemId(record.preview.id) &&
          text(record.preview.recipe) &&
          text(record.preview.note, 1024, true) &&
          record.items.some((id) => id !== null) &&
          record.selection !== null &&
          record.preview.recipe === (record.selection.kind === 'named' ? '命名配方' : record.selection.id)),
      'preview is not bound to its original selection',
    );
    if (record.preview) {
      check(!roots.has(record.preview.id), 'a preview has another material or preview root');
      roots.add(record.preview.id);
    }
    check(
      record.selection === null || record.items.some((id) => id !== null),
      'an empty workbench has a selection',
    );
    check((record.preview === null) === (record.selection === null), 'selection has no original preview');
    if (record.selection?.kind === 'named' && record.selection.source === 'static')
      check(record.selection.index < data.staticRecipes.length, 'static selection index is missing');
  }
  return data;
}

/** Preliminary explicit membership only; complete ownership is checked after all item graphs exist. */
export function checkpointFusionRoots(saved) {
  const roots = new Map();
  if (![3, 4, 5, 6, 7, 8].includes(saved?.version) || ![7, 8].includes(saved.interactions?.version))
    return roots;
  for (const record of readHostFusion(saved.interactions.fusion).records) {
    const materials = record.items.filter((id) => id !== null),
      preview = record.preview?.id ?? null;
    roots.set(
      record.actorId,
      Object.freeze({
        materials: Object.freeze(materials),
        preview,
        ids: Object.freeze([...materials, ...(preview === null ? [] : [preview])]),
      }),
    );
  }
  return roots;
}

function petSlot(slot, maximum) {
  if (slot === '武器' || slot === '防具') return true;
  const match = /^饰品([1-9]\d*)$/.exec(slot);
  return match !== null && counter(Number(match[1])) && Number(match[1]) <= maximum;
}

function compatibleGear(slot, record) {
  const type = record.配置?.类型;
  // The detached native decoder separately proves constructor/prototype compatibility.
  // Here the original saved category and canonical slot must agree before any authority exists.
  return slot === '武器' ? type === '武器' : slot === '防具' ? type === '防御装备' : type === '饰品';
}

/** Validate reserved roots against the whole already-decoded DATA graph, never against native objects. */
export function validateHostFusionGraph(saved, { actors, items, owners, worldItems }) {
  if (![3, 4, 5, 6, 7, 8].includes(saved?.version) || ![7, 8].includes(saved.interactions?.version)) return null;
  const data = readHostFusion(saved.interactions.fusion),
    byId = new Map(actors.map((actor) => [actor.id, actor])),
    fusionRoots = new Set(),
    previews = new Set(),
    activeSources = new Set(),
    referencedSources = new Set(),
    topByActor = new Map(),
    gearClaims = new Map();
  let discovered;
  try {
    discovered = readRecipeList(saved.game.配方信息?.已发现的程序生成配方 ?? [], {
      uniqueDescriptions: true,
    });
  } catch {
    check(false, 'generated selections have no original knowledge table');
  }
  const noteReference = (reference) => {
    if (reference?.kind !== 'item') return;
    referencedSources.add(reference.id);
    if (reference.active === true) activeSources.add(reference.id);
  };
  for (const actor of actors) {
    topByActor.set(actor.id, new Map(actor.items.map((record) => [record.唯一标识符串, record])));
    for (const status of [...actor.statuses, ...actor.petStatuses]) {
      noteReference(status.source);
      for (const charge of status.armorCharges ?? [])
        if (charge.source !== null) referencedSources.add(charge.source);
    }
    for (const pet of actor.petState) noteReference(pet.damageSource);
  }
  for (const monster of saved.monsters ?? []) noteReference(monster.status?.source);
  for (const entry of saved.mercenaries ?? [])
    if (entry.phase === 'arrival') noteReference(entry.state?.status?.source);
  for (const record of items.values()) {
    if (!petTypes.has(record.类名)) continue;
    const references = record.配置?.数据?.装备标识;
    if (!object(references)) continue;
    for (const [slot, id] of Object.entries(references)) {
      if (id === null) continue;
      const claims = gearClaims.get(id) ?? [];
      claims.push({ petId: record.唯一标识符串, slot });
      gearClaims.set(id, claims);
    }
  }
  for (const session of data.records) {
    const actor = byId.get(session.actorId),
      top = topByActor.get(session.actorId);
    check(actor && top && actor.id !== saved.localId, 'session has no original native body');
    const root = (id, preview = false) => {
      const record = top.get(id),
        config = record?.配置;
      check(
        shape(record, ['类名', '唯一标识符串', '配置']) &&
          record.唯一标识符串 === id &&
          text(record.类名) &&
          record.类名 !== 'Object' &&
          object(config) &&
          items.has(id) &&
          recordKey(items.get(id)) === recordKey(record) &&
          owners.get(id) === actor.id &&
          !worldItems.has(id) &&
          !actor.inventory.includes(id) &&
          !actor.pets.includes(id) &&
          !actor.equipment.some((entry) => entry.id === id) &&
          !activeSources.has(id) &&
          (!preview || !referencedSources.has(id)) &&
          !gearClaims.has(id) &&
          !fusionRoots.has(id),
        'reserved root has another owner, membership, equipment or active source',
      );
      fusionRoots.add(id);
      if (preview) previews.add(id);
      return record;
    };
    const materials = session.items.map((id, index) => {
      if (id === null) return null;
      const record = root(id),
        config = record.配置,
        gold = record.类名 === '金币';
      check(
        config.是否隐藏 !== true &&
          config.是否正常物品 !== false &&
          config.能否拾起 === true &&
          config.已装备 === false &&
          config.装备槽位 === null &&
          counter(config.数量) &&
          config.数量 > 0 &&
          (gold
            ? session.gold[index] === config.数量 &&
              counter(config.最大堆叠数量) &&
              config.数量 <= config.最大堆叠数量
            : session.gold[index] === 0 && config.数量 === 1),
        'material flags, native quantity or gold receipt changed',
      );
      return record;
    });
    const preview = session.preview ? root(session.preview.id, true) : null;
    if (preview)
      check(
        counter(preview.配置.数量) &&
          preview.配置.数量 > 0 &&
          preview.配置.已装备 !== true &&
          preview.配置.是否隐藏 !== true &&
          (preview.配置.装备槽位 === null || preview.配置.装备槽位 === undefined),
        'preview has active equipment or an invalid native quantity',
      );
    if (session.selection?.kind === 'named') {
      const recipes = session.selection.source === 'static' ? data.staticRecipes : discovered,
        recipe = recipes[session.selection.index],
        names = materials
          .filter(Boolean)
          .map((record) => record.配置.名称)
          .sort(),
        required = recipe?.输入?.slice().sort();
      check(
        recipe &&
          required.length === names.length &&
          required.every((name, index) => name === names[index]) &&
          (!preview || (preview.类名 === recipe.输出类 && preview.配置.数量 === (recipe.输出数量 ?? 1))),
        'named selection does not match original inputs and preview output',
      );
    }
  }
  // A top-level reserved root cannot secretly remain in another native item's embedded inventory.
  for (const actor of actors)
    for (const top of actor.items) {
      const stack = Object.values(top);
      while (stack.length) {
        const value = stack.pop();
        if (!value || typeof value !== 'object') continue;
        check(
          !(typeof value.类名 === 'string' && object(value.配置) && fusionRoots.has(value.唯一标识符串)),
          'reserved root also appears in an embedded item record',
        );
        for (const child of Object.values(value)) stack.push(child);
      }
    }
  for (const actor of actors) {
    const top = topByActor.get(actor.id),
      pets = actor.items.filter((record) => petTypes.has(record.类名)),
      petStates = new Map(actor.petState.map((entry) => [entry.id, entry]));
    check(
      pets.length === petStates.size && pets.every((pet) => petStates.has(pet.唯一标识符串)),
      'private pet state is incomplete',
    );
    for (const pet of pets) {
      const id = pet.唯一标识符串,
        config = pet.配置,
        fields = config.数据,
        references = fields?.装备标识,
        embedded = fields?.装备记录,
        preview = previews.has(id),
        reserved = fusionRoots.has(id);
      check(
        object(fields) &&
          object(references) &&
          object(embedded) &&
          counter(fields.饰品栏数量) &&
          config.是否已放置 === actor.pets.includes(id) &&
          (!reserved ||
            preview ||
            (config.数量 === 1 && config.最大堆叠数量 === 1 && config.已装备 !== true)) &&
          (!preview || !actor.petStatuses.some((entry) => entry.pet === id)),
        'pet root has changed placement, state or scalar quantity',
      );
      check(
        Object.keys(embedded).every((slot) => Object.hasOwn(references, slot) && references[slot] !== null),
        'pet has unreferenced embedded gear',
      );
      for (const [slot, gearId] of Object.entries(references)) {
        check(
          petSlot(slot, fields.饰品栏数量) && (gearId === null || itemId(gearId)),
          'pet equipment slot is invalid',
        );
        if (gearId === null) continue;
        const gear = top.get(gearId),
          claims = gearClaims.get(gearId);
        check(
          !preview &&
            gear &&
            compatibleGear(slot, gear) &&
            owners.get(gearId) === actor.id &&
            !worldItems.has(gearId) &&
            actor.inventory.includes(gearId) &&
            !actor.pets.includes(gearId) &&
            !actor.equipment.some((entry) => entry.id === gearId) &&
            !fusionRoots.has(gearId) &&
            gear.配置.是否隐藏 === true &&
            gear.配置.数量 === 1 &&
            gear.配置.已装备 !== true &&
            (gear.配置.装备槽位 === null || gear.配置.装备槽位 === undefined) &&
            claims?.length === 1 &&
            claims[0].petId === id &&
            claims[0].slot === slot &&
            object(embedded[slot]) &&
            recordKey(embedded[slot]) === recordKey(gear),
          'pet gear lacks its unique original hidden-inventory slot and record',
        );
      }
      if (preview) check(Object.keys(embedded).length === 0, 'fresh pet preview has embedded equipment');
    }
  }
  return data;
}
