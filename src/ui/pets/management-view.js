import {
  renderPetInfo,
  renderPetSkill,
  createPetSlot,
  petEquipmentIdentity,
  equippedClasses,
  choiceClasses,
} from './panels.js';
import {
  assertItemOwner,
  getItemOwner,
  invokeOwnedItem,
  resolveItemDomain,
} from '../../features/items/ownership.js';
import { applyPetManagementStyle, petManagementStyles } from './styles.js';
import { formatPetTooltip } from './pet-tooltip.js';

// A callback keeps the view that created it. Late binding may not silently turn a
// local DOM callback into an operation on another owner's or another domain's UI.
function assertView(pet, context) {
  assertItemOwner(context.actor, pet);
  if (getItemOwner(pet) && resolveItemDomain(pet, 'petView').ports !== context.ports)
    throw new TypeError('Pet view execution context changed');
}

function action(pet, context, name, args = []) {
  assertView(pet, context);
  const method = context.ports.effects.getAction(context.actor, pet, name);
  assertView(pet, context);
  const result = invokeOwnedItem(context.actor, pet, method, args);
  assertView(pet, context);
  return result;
}

function itemName(pet, item, context) {
  assertView(pet, context);
  assertItemOwner(context.actor, item);
  const method = context.ports.effects.getItemName(context.actor, item);
  assertView(pet, context);
  const result = invokeOwnedItem(context.actor, item, method, []);
  assertView(pet, context);
  return result;
}

function effect(pet, context, selector, args = []) {
  assertView(pet, context);
  const method = context.ports.effects[selector](context.actor);
  assertView(pet, context);
  const result = Reflect.apply(method, undefined, args);
  assertView(pet, context);
  return result;
}

function element(pet, context, tag) {
  assertView(pet, context);
  const node = context.ports.document.createElement(tag);
  assertView(pet, context);
  return node;
}

function fade(node) {
  applyPetManagementStyle(node, {
    transform: petManagementStyles.fadeTransform,
    opacity: petManagementStyles.fadeOpacity,
  });
}

function closePanel(pet, window, context) {
  assertView(pet, context);
  // A panel whose fade-out is pending; a second close click must not release the lock again.
  if (window.宠物管理窗口关闭中) return;
  window.宠物管理窗口关闭中 = true;
  fade(window);
  effect(pet, context, 'getSchedule', [
    () => {
      assertView(pet, context);
      context.actor.attributes.允许移动 -= 1;
      context.actor.attributes.允许移动 = Math.max(0, context.actor.attributes.允许移动);
      window.remove();
    },
    300,
  ]);
  context.ports.panel.current = null;
}

/** Deployment closes the currently open panel. v1535's ordinary close button did not clamp the
 * movement counter and released it again on every click during the fade-out.
 */
export function closePetManagement(pet, context) {
  assertView(pet, context);
  if (context.ports.panel.current) closePanel(pet, context.ports.panel.current, context);
}

export function usePet(pet, context) {
  action(pet, context, '打开宠物管理窗口');
  return true;
}

export function openPetManagement(pet, context) {
  assertView(pet, context);
  if (context.ports.inventoryVisible) effect(pet, context, 'getToggleInventory');
  context.actor.attributes.允许移动 += 1;
  if (context.ports.panel.current) {
    effect(pet, context, 'getNotify', ['一次只能打开一个宠物管理窗口', '错误']);
    context.actor.attributes.允许移动--;
    context.actor.attributes.允许移动 = Math.max(0, context.actor.attributes.允许移动);
    return;
  }
  const window = element(pet, context, 'div');
  window.className = '宠物管理窗口';
  context.ports.panel.current = window;
  const information = action(pet, context, '创建基本信息面板');
  const equipment = action(pet, context, '创建装备面板');
  const accessories = action(pet, context, '创建饰品面板');
  const skills = action(pet, context, '创建技能面板');
  const buttons = element(pet, context, 'div');
  applyPetManagementStyle(buttons, petManagementStyles.buttonRow);
  const deploy = element(pet, context, 'button');
  deploy.className = '通用按钮';
  deploy.textContent = pet.是否已放置 ? '召回宠物' : '放出宠物';
  deploy.onclick = () => {
    action(pet, context, '放出或召回');
    deploy.textContent = pet.是否已放置 ? '召回宠物' : '放出宠物';
  };
  const upgrade = element(pet, context, 'button');
  upgrade.className = '通用按钮';
  upgrade.textContent = `升级宠物（${pet.自定义数据.get('升级所需金币')} 金币）`;
  context.ports.events.on(upgrade, 'click', () => {
    action(pet, context, '升级');
    action(pet, context, '更新基本信息面板', [information]);
    upgrade.textContent = `升级宠物（${pet.自定义数据.get('升级所需金币')} 金币）`;
  });
  buttons.appendChild(deploy);
  buttons.appendChild(upgrade);
  window.升级按钮 = upgrade;
  const close = element(pet, context, 'button');
  close.className = '关闭按钮';
  close.textContent = '×';
  close.onclick = () => closePanel(pet, window, context);
  window.appendChild(close);
  window.appendChild(information);
  window.appendChild(equipment);
  window.appendChild(accessories);
  window.appendChild(skills);
  window.appendChild(buttons);
  context.ports.document.body.appendChild(window);
}

export function refreshPetManagement(pet, context) {
  assertView(pet, context);
  if (!context.ports.panel.current) return;
  const information = context.ports.panel.current.querySelector('.宠物基本信息面板');
  if (information) action(pet, context, '更新基本信息面板', [information]);
  const equipment = context.ports.panel.current.querySelector('.宠物装备面板');
  if (equipment) {
    const nextEquipment = action(pet, context, '创建装备面板');
    equipment.replaceWith(nextEquipment);
  }
  const accessories = context.ports.panel.current.querySelector('.宠物饰品面板');
  if (accessories) {
    const nextAccessories = action(pet, context, '创建饰品面板');
    accessories.replaceWith(nextAccessories);
  }
  const window = context.ports.panel.current;
  const upgrade = [...window.querySelectorAll('.通用按钮')].find((button) => button === window.升级按钮);
  if (upgrade) upgrade.textContent = `升级宠物（${pet.自定义数据.get('升级所需金币')} 金币）`;
}

export function createPetInfoPanel(pet, context) {
  const panel = element(pet, context, 'div');
  panel.className = '宠物基本信息面板';
  action(pet, context, '更新基本信息面板', [panel]);
  return panel;
}

export function updatePetInfoPanel(pet, panel, context) {
  assertView(pet, context);
  const data = pet.自定义数据;
  renderPetInfo(panel, {
    title: pet.名称,
    level: data.get('等级'),
    health: data.get('当前生命值'),
    maximumHealth: data.get('最大生命值'),
    experience: data.get('经验值'),
    requiredExperience: data.get('升级所需经验'),
    attack: data.get('基础攻击力'),
    defense: data.get('基础防御力'),
    dormant: data.get('休眠中'),
  });
}

export function createPetEquipmentPanel(pet, context) {
  const panel = element(pet, context, 'div');
  panel.className = '宠物装备面板';
  panel.innerHTML = '<h4>装备</h4>';
  const weapon = action(pet, context, '创建装备槽', ['武器']);
  const armor = action(pet, context, '创建装备槽', ['防具']);
  panel.appendChild(weapon);
  panel.appendChild(armor);
  return panel;
}

export function createPetAccessoryPanel(pet, context) {
  const panel = element(pet, context, 'div');
  panel.className = '宠物饰品面板';
  panel.innerHTML = '<h4>饰品</h4>';
  const slots = element(pet, context, 'div');
  slots.className = '宠物装备格子容器';
  const count = pet.自定义数据.get('饰品栏数量') || 0;
  slots.style.gridTemplateColumns = petManagementStyles.accessoryColumns(count);
  for (let i = 1; i <= count; i++) {
    const slot = action(pet, context, '创建装备槽', [`饰品${i}`]);
    slots.appendChild(slot);
  }
  panel.appendChild(slots);
  return panel;
}

export function createPetEquipmentSlot(pet, slot, context) {
  const node = createPetSlot((tag) => element(pet, context, tag), slot);
  const item = pet.自定义数据.get('装备')[slot];
  assertItemOwner(context.actor, item);
  if (
    item &&
    (item?.自定义数据?.get('耐久') > 0 ||
      !(item instanceof context.ports.types.武器类 || item instanceof context.ports.types.防御装备类))
  ) {
    const equipped = action(pet, context, '创建装备物品元素', [item, slot]);
    node.appendChild(equipped);
  } else {
    const choose = element(pet, context, 'button');
    choose.className = '通用按钮';
    choose.textContent = `装备${slot}`;
    context.ports.events.on(choose, 'click', () => {
      action(pet, context, slot.startsWith('饰品') ? '显示饰品选择' : '显示装备选择', [slot]);
    });
    node.appendChild(choose);
  }
  return node;
}

// Equipped and selectable rows share identity rendering, not their command or
// closing behavior. Their CSS classes and button lifecycles remain distinct.
function createEquipmentIdentity(pet, item, classes, context) {
  assertView(pet, context);
  assertItemOwner(context.actor, item);
  return petEquipmentIdentity(
    (tag) => element(pet, context, tag),
    classes,
    { icon: item.图标, color: item.颜色表[item.颜色索引] },
    () => itemName(pet, item, context),
  );
}

export function createPetEquippedItem(pet, item, slot, context) {
  const { row, icon, name } = createEquipmentIdentity(pet, item, equippedClasses, context);
  const remove = element(pet, context, 'button');
  remove.className = '通用按钮';
  remove.textContent = '卸下';
  context.ports.events.on(remove, 'click', () => {
    assertItemOwner(context.actor, item);
    action(pet, context, '卸下装备', [slot]);
    action(pet, context, '更新宠物管理窗口');
  });
  row.appendChild(icon);
  row.appendChild(name);
  row.appendChild(remove);
  return row;
}

export function showPetAccessorySelection(pet, slot, context) {
  action(pet, context, '显示装备选择', [slot, '饰品']);
}

export function showPetEquipmentSelection(pet, slot, filter, context) {
  assertView(pet, context);
  const overlay = element(pet, context, 'div');
  overlay.className = '宠物装备选择遮罩';
  const dialog = element(pet, context, 'div');
  dialog.className = '宠物装备选择弹窗';
  const title = element(pet, context, 'h4');
  title.textContent = `选择${slot}`;
  dialog.appendChild(title);
  const list = element(pet, context, 'div');
  list.className = '宠物装备选择列表';
  const available = [...context.actor.inventory.values()].filter((item) => {
    assertView(pet, context);
    assertItemOwner(context.actor, item);
    // Only accessories filter hidden items in v1535; this is not equip eligibility.
    if (filter === '饰品') return item.类型 === '饰品' && !item.是否隐藏;
    return (
      (slot === '武器' && item instanceof context.ports.types.武器类) ||
      (slot === '防具' && item instanceof context.ports.types.防御装备类)
    );
  });
  if (available.length === 0) {
    const notice = element(pet, context, 'div');
    notice.className = '无装备提示';
    notice.textContent = `无可用${filter || slot}装备`;
    list.appendChild(notice);
  } else {
    available.forEach((item) => {
      const selectable = action(pet, context, '创建可选装备元素', [item, slot]);
      list.appendChild(selectable);
    });
  }
  dialog.appendChild(list);
  const close = element(pet, context, 'button');
  close.className = '关闭按钮';
  close.textContent = '×';
  close.onclick = () => {
    assertView(pet, context);
    fade(dialog);
    effect(pet, context, 'getSchedule', [
      () => {
        assertView(pet, context);
        overlay.remove();
      },
      300,
    ]);
  };
  dialog.appendChild(close);
  overlay.appendChild(dialog);
  context.ports.document.querySelector('.宠物管理窗口').appendChild(overlay);
}

export function createPetSelectableItem(pet, item, slot, context) {
  const { row, icon, name } = createEquipmentIdentity(pet, item, choiceClasses, context);
  const choose = element(pet, context, 'button');
  choose.className = '宠物装备选择确认按钮';
  choose.textContent = '选择';
  context.ports.events.on(choose, 'click', () => {
    // One choice per chooser: v1535 accepted further clicks during the 300ms fade, equipping again
    // and scheduling another removal of a mask that was already gone (TypeError on null.remove).
    const mask = context.ports.document.querySelector('.宠物装备选择遮罩');
    if (!mask || mask.宠物装备选择已确认) return;
    mask.宠物装备选择已确认 = true;
    assertItemOwner(context.actor, item);
    action(pet, context, '装备物品', [item, slot]);
    assertItemOwner(context.actor, item);
    const dialog = context.ports.document.querySelector('.宠物装备选择弹窗');
    fade(dialog);
    effect(pet, context, 'getSchedule', [
      () => {
        assertView(pet, context);
        mask.remove();
      },
      300,
    ]);
    effect(pet, context, 'getRefreshEquipment');
    effect(pet, context, 'getRefreshInventory');
  });
  row.appendChild(icon);
  row.appendChild(name);
  row.appendChild(choose);
  return row;
}

export function createPetSkillPanel(pet, context) {
  const panel = element(pet, context, 'div');
  panel.className = '宠物技能面板';
  panel.innerHTML = '<h4>技能</h4>';
  const skills = pet.自定义数据.get('技能');
  if (skills && skills.length > 0) {
    skills.forEach((skill) => {
      const node = element(pet, context, 'div');
      renderPetSkill(node, { name: skill.名称, level: skill.等级, description: skill.描述 });
      panel.appendChild(node);
    });
  } else panel.innerHTML += '<p>暂无技能</p>';
  return panel;
}

/** Panda/jellyfish upgrade tails clear then nest a new panel. Do not turn this
 * into the general refresh or hide the legacy error when no management panel exists.
 */
export function refreshPetSkills(pet, context) {
  assertView(pet, context);
  context.ports.panel.current.querySelector('.宠物技能面板').innerHTML = '';
  context.ports.panel.current
    .querySelector('.宠物技能面板')
    .appendChild(action(pet, context, '创建技能面板'));
}

export function getPetTooltip(pet, context) {
  assertView(pet, context);
  return formatPetTooltip(
    pet,
    () => action(pet, context, '获取名称'),
    (item) => itemName(pet, item, context),
  );
}
