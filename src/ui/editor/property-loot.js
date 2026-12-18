import { createPropertyField } from './property-fields.js';
import { createPropertyAddButton } from './property-list-controls.js';
import { openMonsterDropSelector } from './property-drop-selector.js';

function createDropEditor(session) {
  const container = session.ports.document.createElement('div');
  container.id = 'monster-drop-editor';
  container.innerHTML =
    '<h5 style="margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;">掉落物</h5>';
  container.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';
  const display = session.ports.document.createElement('div');
  display.id = 'monster-drop-display';
  display.style.cssText =
    'background: rgba(0,0,0,0.2); padding: 8px; border-radius: 6px; min-height: 40px; display: flex; align-items: center; justify-content: center;';
  const buttons = session.ports.document.createElement('div');
  buttons.style.cssText = 'display: flex; gap: 10px;';
  const change = session.ports.document.createElement('button');
  change.textContent = '更换';
  change.className = '菜单按钮';
  change.style.cssText = 'padding: 5px 10px; font-size: 0.8em; flex-grow: 1;';
  const edit = session.ports.document.createElement('button');
  edit.textContent = '编辑属性';
  edit.className = '菜单按钮';
  edit.style.cssText = 'padding: 5px 10px; font-size: 0.8em; flex-grow: 1;';
  buttons.appendChild(change);
  buttons.appendChild(edit);
  container.appendChild(display);
  container.appendChild(buttons);
  session.view.content.appendChild(container);
  return { display, change, edit };
}

function refreshDropDisplay(target, display, edit) {
  const drop = target.掉落物;
  if (drop) {
    display.innerHTML = `
      <span style="font-size: 1.2em; margin-right: 8px;">${drop.图标 || '？'}</span>
      <span>${drop.获取名称()}</span>
    `;
    edit.disabled = false;
  } else {
    display.textContent = '无掉落物';
    edit.disabled = true;
  }
}

/** The controller owns the type dispatch; this function only renders its section. */
export function renderMonsterLoot(session) {
  const { target, view } = session;
  const { display, change, edit } = createDropEditor(session);
  const refresh = () => refreshDropDisplay(target, display, edit);
  refresh();
  edit.onclick = () => {
    if (target.掉落物) {
      Reflect.apply(session.ports.effects.getOpenChildEditor(session.ports.actor), undefined, [
        target,
        '掉落物',
        {
          保存回调: refresh,
          标题文本: `编辑 ${target.类型} 的掉落物`,
        },
      ]);
    }
  };
  change.onclick = () => {
    openMonsterDropSelector(session, refresh);
  };
  view.content.appendChild(createPropertyField(session, '掉落概率', target.掉落概率, target));
}

function createMonumentRewardRow(session, reward, index, rewards, allItems, redraw) {
  const row = session.ports.document.createElement('div');
  row.className = 'reward-item';
  row.style.cssText = 'display: flex; gap: 5px; align-items: center; margin-bottom: 5px;';
  const select = session.ports.document.createElement('select');
  allItems.forEach((definition) => {
    // This editor allocates the option before construction; the room-reward
    // selector does the reverse and cannot reuse a cached preview helper.
    const option = session.ports.document.createElement('option');
    option.value = definition.类.name;
    const preview = new definition.类({});
    option.textContent = preview.名称 || preview.类型;
    if (reward.类名 === definition.类.name) option.selected = true;
    select.appendChild(option);
  });
  select.onchange = () => {
    rewards[index].类名 = select.value;
    rewards[index].配置 = {};
  };
  const remove = session.ports.document.createElement('button');
  remove.textContent = '×';
  remove.onclick = () => {
    rewards.splice(index, 1);
    redraw();
  };
  row.appendChild(select);
  row.appendChild(remove);
  return row;
}

/** Monument rewards capture one descriptor array, unlike live room rewards. */
export function renderMonumentRewards(session) {
  const { target, view } = session;
  const container = session.ports.document.createElement('div');
  container.id = 'custom-reward-container';
  container.innerHTML =
    '<h5 style="margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;">自定义奖励</h5>';
  const rewards = target.自定义数据.get('自定义奖励') || [];
  const { items: allItems } = Reflect.apply(
    session.ports.effects.getDefinitions(session.ports.actor),
    undefined,
    [],
  );
  const redraw = () => {
    container.querySelectorAll('.reward-item').forEach((element) => element.remove());
    rewards.forEach((reward, index) => {
      const row = createMonumentRewardRow(session, reward, index, rewards, allItems, redraw);
      container.appendChild(row);
    });
  };
  const add = createPropertyAddButton(
    session,
    () => '添加奖励物品',
    () => {
      rewards.push({ 类名: allItems[0].类.name, 配置: {} });
      redraw();
    },
  );
  redraw();
  container.appendChild(add);
  view.content.appendChild(container);
}
