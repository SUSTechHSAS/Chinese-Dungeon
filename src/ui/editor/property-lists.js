import { createPropertyField } from './property-fields.js';
import { createPropertyAddButton, sortPropertyItemPool } from './property-list-controls.js';

function createListFrame(session, title, border) {
  const editor = session.ports.document.createElement('div');
  editor.className = 'npc-list-editor';
  const heading = session.ports.document.createElement('h5');
  heading.textContent = title;
  heading.style.cssText = border
    ? 'margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;'
    : 'margin-top: 15px; padding-top: 10px;';
  editor.appendChild(heading);
  const list = session.ports.document.createElement('div');
  editor.appendChild(list);
  return { editor, list };
}

function createListRow(session) {
  const row = session.ports.document.createElement('div');
  row.className = 'npc-list-item';
  return row;
}

/** A preview is deliberately constructed per option, including every redraw.
 * Construction may consume RNG or change live getters; do not cache instances.
 */
function createItemSelect(session, pool, readClassName) {
  const select = session.ports.document.createElement('select');
  const selected = readClassName();
  pool.forEach((definition) => {
    const preview = new definition.类({});
    const option = session.ports.document.createElement('option');
    option.value = definition.类.name;
    option.textContent = preview.名称 || preview.类型;
    if (definition.类.name === selected) option.selected = true;
    select.appendChild(option);
  });
  return select;
}

function createDeleteButton(session, remove) {
  const button = session.ports.document.createElement('button');
  button.textContent = '×';
  button.className = 'delete-button';
  button.onclick = remove;
  return button;
}

function createRewardRow(session, item, index, pool, room, redraw) {
  const row = createListRow(session);
  const select = createItemSelect(session, pool, () => item.类名);
  select.onchange = () => {
    const className = select.value;
    const previous = room.自定义奖励[index];
    if (previous && previous.类名 !== className) {
      previous.类名 = className;
      previous.配置 = {};
    }
  };
  const remove = createDeleteButton(session, () => {
    room.自定义奖励.splice(index, 1);
    redraw();
  });
  const edit = session.ports.document.createElement('button');
  edit.textContent = '✏️';
  edit.className = 'menu-button';
  edit.style.cssText =
    'padding: 5px; font-size: 0.8em; margin-left: 5px; background: #2196f3; border: none; border-radius: 50%; width: 24px; height: 24px; line-height: 1;';
  edit.onclick = () => {
    Reflect.apply(session.ports.effects.getOpenChildEditor(session.ports.actor), undefined, [
      room,
      '自定义奖励',
      {
        索引: index,
        保存回调: redraw,
        标题文本: `编辑奖励 #${index + 1}`,
      },
    ]);
  };
  row.appendChild(select);
  row.appendChild(edit);
  row.appendChild(remove);
  return row;
}

/** Rewards edit descriptors on the live room, not the ignored old list argument. */
export function createRewardListEditor(session, container, title, _currentItems, pool, room) {
  const { editor, list } = createListFrame(session, title, false);
  const redraw = () => {
    list.innerHTML = '';
    (room.自定义奖励 || []).forEach((item, index) => {
      const row = createRewardRow(session, item, index, pool, room, redraw);
      list.appendChild(row);
    });
  };
  const add = createPropertyAddButton(
    session,
    () => '+ 添加奖励',
    () => {
      if (!room.自定义奖励) room.自定义奖励 = [];
      const defaultItem = pool[0];
      room.自定义奖励.push({ 类名: defaultItem.类.name, 配置: {} });
      redraw();
    },
  );
  editor.appendChild(add);
  redraw();
  container.appendChild(editor);
  return () => room.自定义奖励;
}

function createReinforcementCheckbox(session, item, label, isDemand) {
  const container = session.ports.document.createElement('div');
  container.style.cssText = 'display: flex; align-items: center; gap: 5px;';
  const checkbox = session.ports.document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = isDemand ? item.强化需求 : item.强化;
  const caption = session.ports.document.createElement('label');
  caption.textContent = label;
  caption.style.fontSize = '0.8em';
  container.appendChild(checkbox);
  container.appendChild(caption);
  return container;
}

function createStockRow(session, item, index, pool, label, isDemand, items, redraw) {
  const row = createListRow(session);
  const select = createItemSelect(session, pool, () => (isDemand ? item.类名 : item.constructor.name));
  const checkbox = createReinforcementCheckbox(session, item, label, isDemand);
  const remove = createDeleteButton(session, () => {
    items.splice(index, 1);
    redraw();
  });
  row.appendChild(select);
  row.appendChild(checkbox);
  row.appendChild(remove);
  return row;
}

function demandDescriptor(preview, reinforced, readClassName) {
  return {
    名称: preview.名称,
    强化需求: reinforced,
    图标: preview.图标,
    颜色索引: preview.颜色索引,
    类名: readClassName(),
  };
}

/** Stock is reconstructed from the current DOM; demand entries remain descriptors. */
function readItemList(session, list, isDemand) {
  const items = [];
  const rows = list.querySelectorAll('.npc-list-item');
  rows.forEach((row) => {
    const className = row.querySelector('select').value;
    const reinforced = row.querySelector('input[type="checkbox"]').checked;
    const Constructor = session.ports.constructors[className];
    if (Constructor) {
      if (isDemand) {
        const preview = new Constructor({});
        items.push(demandDescriptor(preview, reinforced, () => className));
      } else items.push(new Constructor({ 强化: reinforced, 已解锁: true }));
    }
  });
  return items;
}

/** Unlike rewards, add/delete keep the captured array, and select/checkbox edits
 * are only committed by the returned reader. Redraw discards unsaved DOM edits.
 */
export function createItemListEditor(session, container, title, currentItems, pool, label, isDemand) {
  const { editor, list } = createListFrame(session, title, true);
  const redraw = () => {
    list.innerHTML = '';
    currentItems.forEach((item, index) => {
      const row = createStockRow(session, item, index, pool, label, isDemand, currentItems, redraw);
      list.appendChild(row);
    });
  };
  const add = createPropertyAddButton(
    session,
    () => `+ 添加${title.slice(0, -2)}`,
    () => {
      if (isDemand) {
        const defaultItem = pool[0];
        const preview = new defaultItem.类({});
        currentItems.push(demandDescriptor(preview, false, () => defaultItem.类.name));
      } else currentItems.push(new pool[0].类({}));
      redraw();
    },
  );
  editor.appendChild(add);
  redraw();
  container.appendChild(editor);
  return () => readItemList(session, list, isDemand);
}

function saveNpcFields(target, content, listKey) {
  content.querySelectorAll('input, select').forEach((input) => {
    const key = input.dataset.key;
    if (input.dataset.isCustom === 'true' && key !== listKey) {
      target.自定义数据.set(
        key,
        input.type === 'checkbox'
          ? input.checked
          : isNaN(parseFloat(input.value))
            ? input.value
            : parseFloat(input.value),
      );
    }
  });
}

function installNpcSave(session, readItems, listKey, message) {
  const { target, view } = session;
  const content = view.content;
  view.save.onclick = () => {
    Reflect.apply(session.ports.effects.getSaveHistory(session.ports.actor), undefined, []);
    const items = readItems();
    target.自定义数据.set(listKey, items);
    saveNpcFields(target, content, listKey);
    Reflect.apply(session.ports.effects.getNotify(session.ports.actor), undefined, [message, '成功']);
    Reflect.apply(session.ports.effects.getClose(session.ports.actor), undefined, []);
  };
}

export function renderMerchantProperties(session) {
  const { target, view } = session;
  if (!(target instanceof session.ports.types.神秘商人)) return false;
  view.content.appendChild(
    createPropertyField(session, '刷新次数', target.自定义数据.get('刷新次数'), target, true),
  );
  const { items: allItems } = Reflect.apply(
    session.ports.effects.getDefinitions(session.ports.actor),
    undefined,
    [],
  );
  const pool = allItems.filter((definition) => new definition.类({}).是否正常物品);
  sortPropertyItemPool(pool);
  const readItems = createItemListEditor(
    session,
    view.content,
    '库存物品',
    target.自定义数据.get('库存'),
    pool,
    '强化',
    false,
  );
  installNpcSave(session, readItems, '库存', '商人属性已保存');
  return true;
}

export function renderExplorerProperties(session) {
  const { target, view } = session;
  if (!(target instanceof session.ports.types.探险家)) return false;
  view.content.appendChild(
    createPropertyField(session, '交易次数', target.自定义数据.get('交易次数'), target, true),
  );
  const { items: allItems } = Reflect.apply(
    session.ports.effects.getDefinitions(session.ports.actor),
    undefined,
    [],
  );
  // Repeated construction and short circuiting are observable (including RNG).
  const pool = allItems.filter(
    (definition) =>
      new definition.类({}).是否正常物品 &&
      new definition.类({}).类型 !== '钥匙' &&
      new definition.类({}).类型 !== '金币',
  );
  sortPropertyItemPool(pool);
  const readItems = createItemListEditor(
    session,
    view.content,
    '收购需求',
    target.自定义数据.get('收购需求'),
    pool,
    '需要强化',
    true,
  );
  installNpcSave(session, readItems, '收购需求', '探险家属性已保存');
  return true;
}
