import { showPropertyInteractionDialog } from './property-interaction-dialog.js';
import { sortPropertyItemPool } from './property-list-controls.js';

function getItemOptionsHTML(items, current) {
  const pool = items.filter((definition) => {
    try {
      return new definition.类({}).是否正常物品;
    } catch (error) {
      return false;
    }
  });
  const options = sortPropertyItemPool(pool)
    .map(
      (definition) =>
        `<option value="${definition.类.name}" ${definition.类.name === current ? 'selected' : ''}>${new definition.类({}).名称}</option>`,
    )
    .join('');
  return '<option value="">-- 请选择物品 --</option>' + options;
}

function acceptDialogueAction(editor, actions, container, data) {
  const { ports } = editor.session;
  const type = data.actionType;
  if (type === 'giveItem') {
    const className = data.itemClass;
    if (!className || !ports.constructors[className]) {
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['请选择一个有效的物品！', '错误']);
      return false;
    }
    actions.push({ type: 'giveItem', itemClass: className, itemConfig: { 数量: 1 } });
  } else if (type === 'toggleSwitchRB') {
    actions.push({ type: 'toggleSwitch', switchType: 'rb' });
  } else if (type === 'toggleSwitchGP') {
    actions.push({ type: 'toggleSwitch', switchType: 'gp' });
  } else if (type === 'selfDestruct') {
    actions.push({ type: 'selfDestruct' });
  }
  renderDialogueActions(editor, actions, container);
}

export function addDialogueAction(editor, actions, container) {
  const { session } = editor;
  const { ports } = session;
  const markup = `
                    <div class="设置项目">
                        <label>动作类型:</label>
                        <select id="actionType" style="width:100%;">
                            <option value="giveItem">🎁 给予物品</option>
                            <option value="toggleSwitchRB">🔴/🔵 切换红蓝开关</option>
                            <option value="toggleSwitchGP">🟢/🟣 切换绿紫开关</option>
                            <option value="selfDestruct">💥 NPC自毁</option>
                        </select>
                    </div>
                    <div id="itemSelectGroup" class="设置项目">
                        <label>选择物品:</label>
                        <select id="itemClass" style="width:100%;">
                            ${getItemOptionsHTML(editor.items)}
                        </select>
                    </div>
                `;
  showPropertyInteractionDialog(session, '添加动作', markup, (data) =>
    acceptDialogueAction(editor, actions, container, data),
  );
  Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
    () => {
      const typeSelect = ports.document.getElementById('actionType');
      const group = ports.document.getElementById('itemSelectGroup');
      typeSelect.onchange = () => {
        group.style.display = typeSelect.value === 'giveItem' ? 'flex' : 'none';
      };
    },
    50,
  ]);
}

function getActionText(ports, action) {
  let text = '未知';
  if (action.type === 'giveItem') {
    const Item = ports.constructors[action.itemClass];
    const name = Item ? new Item({}).名称 : action.itemClass;
    text = `🎁 ${name}`;
  } else if (action.type === 'toggleSwitch') {
    text = action.switchType === 'rb' ? '🔴🔵切换' : '🟢🟣切换';
  } else if (action.type === 'selfDestruct') {
    text = '💥 自毁';
  }
  return text;
}

function activateActionTag(editor, actions, container, action, index, event) {
  const { ports } = editor.session;
  if (event.target.classList.contains('remove-x')) {
    actions.splice(index, 1);
    renderDialogueActions(editor, actions, container);
  } else if (action.type === 'giveItem') {
    Reflect.apply(ports.effects.getOpenChildEditor(ports.actor), undefined, [
      action,
      'itemConfig',
      {
        关联类名: action.itemClass,
        标题文本: `配置: ${ports.constructors[action.itemClass]?.name || '物品'}`,
        保存回调: () =>
          Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['奖励配置已更新', '成功']),
      },
    ]);
  }
}

export function renderDialogueActions(editor, actions, container) {
  const { ports } = editor.session;
  container.innerHTML = '';
  (actions || []).forEach((action, index) => {
    const tag = ports.document.createElement('span');
    tag.className = 'action-tag';
    const text = getActionText(ports, action);
    tag.innerHTML = `${text} <span class="remove-x" style="cursor:pointer;margin-left:5px;opacity:0.7;">×</span>`;
    tag.onclick = (event) => activateActionTag(editor, actions, container, action, index, event);
    container.appendChild(tag);
  });
}
