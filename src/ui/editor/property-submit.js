import { propertyTextSelectKeys } from '../../features/editor/property-schema.js';
import { mutatePropertyField } from '../../features/editor/property-mutations.js';
import {
  replaceMonsterDrop,
  replaceChallengeRewards,
  setJarContents,
  updateRecipe,
  setEnchantment,
  resizeCentipede,
  regeneratePlacedTraders,
  regenerateLegacyMonsterSkills,
} from '../../features/editor/property-entities.js';
import {
  changeRoomType,
  replaceRoomCandidates,
  containsSpawnPosition,
  setRoomExplored,
  replaceRoomRewards,
} from '../../features/editor/room-properties.js';

/** DOM coercion is shared by ordinary property controls; model rules receive only scalar fields. */
export function readPropertyControlValue(control, key) {
  let value = control.value;
  if (control.type === 'checkbox') value = control.checked;
  else if (control.type === 'number' && !Number.isNaN(parseFloat(value))) value = parseFloat(value);
  else if (control.tagName === 'SELECT' && !propertyTextSelectKeys.includes(key)) value = parseInt(value, 10);
  return value;
}

function submitField({ target, cell, isRoom, view, ports }, control) {
  const key = control.dataset.key;
  if (key === '附魔效果') {
    setEnchantment(target, control.value, ports);
    return;
  }
  if (key === '掉落物') return;
  const isCustom = control.dataset.isCustom === 'true';
  const value = readPropertyControlValue(control, key);
  // Lazy metadata keeps the old branch-specific reads, without giving model rules a DOM node.
  const field = {
    key,
    isCustom,
    value,
    get parent() {
      return control.dataset.parent;
    },
    get parentKey() {
      return control.dataset.parentKey;
    },
  };
  if (!mutatePropertyField(target, cell, field, isRoom, ports)) return;
  if (target instanceof ports.types.巡逻怪物) Reflect.apply(target.初始巡逻, target, []);
  if (target instanceof ports.types.蜈蚣怪物) {
    const length = view.content.querySelector('input[data-key="长度"]');
    if (length) resizeCentipede(target, length.value, ports);
  }
}

function submitMonsterDrop({ target, view: { content }, ports }) {
  const selected = content.querySelector('select[data-key="掉落物"]')?.value;
  replaceMonsterDrop(
    target,
    selected,
    () => {
      const room = content.querySelector('select[data-key="钥匙对应房间ID"]');
      return room ? parseInt(room.value, 10) : -1;
    },
    ports,
  );
}

function submitChallengeRewards({ target, view: { content } }) {
  const names = [];
  content.querySelectorAll('.reward-item').forEach((row) => {
    const name = row.querySelector('select').value;
    if (name) names.push(name);
  });
  replaceChallengeRewards(target, names);
}

function submitJar({ target, view: { content } }) {
  const type = content.querySelector('select[data-key="内容物类型"]');
  const name = content.querySelector('select[data-key="内容物类名"]');
  const floor = content.querySelector('input[data-key="随机层数"]');
  if (type && name && floor) {
    const selected = type.value;
    setJarContents(target, selected, {
      get randomFloor() {
        return floor.value;
      },
      get className() {
        return name.value;
      },
    });
  }
}

function submitRecipe({ target, view: { content }, ports }) {
  const inputs = [];
  content.querySelectorAll('.recipe-input-select').forEach((control) => {
    if (control.value) inputs.push(control.value);
  });
  const output = content.querySelector('#recipe-output-select');
  const option = output.options[output.selectedIndex];
  const outputClass = option.value;
  const outputName = option.dataset.itemName;
  const reinforced = content.querySelector('#recipe-output-reinforced').checked;
  updateRecipe(target, { inputs, outputClass, outputName, reinforced }, ports);
}

function submitRoom({ target: room, view: { content }, ports }, readRewards) {
  const previous = room.类型;
  const next = content.querySelector('select[data-key="类型"]').value;
  changeRoomType(room, previous, next, ports);
  replaceRoomCandidates(room, (accept) => {
    content.querySelectorAll('input[type="checkbox"][data-class-name]').forEach((checkbox) => {
      if (checkbox.checked) accept(checkbox.dataset.className);
    });
  });
  const containsSpawn = containsSpawnPosition(room, ports.actor);
  const explored = content.querySelector('input[data-key="已探索"]').checked;
  if (setRoomExplored(room, containsSpawn, explored)) {
    const control = content.querySelector('input[data-key="已探索"]');
    if (control) control.checked = true;
  }
  replaceRoomRewards(room, readRewards);
}

/** Save is deliberately staged: earlier callbacks can change later controls, entities and world data. */
export function submitPropertyChanges(session, readRewards) {
  const {
    target,
    isRoom,
    view: { content },
    ports,
  } = session;
  Reflect.apply(ports.effects.getSaveHistoryAsync(ports.actor), undefined, []);
  if (target instanceof ports.types.怪物) submitMonsterDrop(session);
  if (target instanceof ports.types.挑战石碑) submitChallengeRewards(session);
  if (target instanceof ports.types.罐子) submitJar(session);
  if (target instanceof ports.types.配方卷轴) submitRecipe(session);
  content.querySelectorAll('input, select, textarea').forEach((control) => submitField(session, control));
  if (isRoom) submitRoom(session, readRewards);
  regeneratePlacedTraders(ports);
  if (target instanceof ports.types.怪物)
    regenerateLegacyMonsterSkills(target, session.legacyReceiver, ports);
  Reflect.apply(ports.effects.getGenerateWalls(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['属性已保存', '成功']);
  Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
}
