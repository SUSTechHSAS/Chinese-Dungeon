import { createEnchantmentPanel, selectEnchantmentCard } from './panels.js';
import { callEnchantmentEffect, callEnchantmentMethod } from '../../features/enchantments/workflow-scope.js';
import { scheduleEnchantment } from '../../features/enchantments/workflow-actions.js';
import { getActiveEquipment } from '../../features/player/equipment-query.js';
import { closeEquipmentEnchantment } from '../../features/enchantments/workflow.js';
export function createEquipmentEnchantmentDialog(scope) {
  scope.check();

  const 弹窗 = createEnchantmentPanel(scope.ports.view.document);
  scope.ports.view.dom.on(弹窗.querySelector('.关闭按钮'), 'click', () => {
    scope.check();

    closeEquipmentEnchantment(scope, 弹窗);
  });
  scope.ports.view.document.body.appendChild(弹窗);
  return 弹窗;
}
export function addEnchantmentConfirmButton(scope, 弹窗) {
  scope.check();

  const 确认按钮 = scope.ports.view.document.createElement('button');
  确认按钮.className = '附魔确认按钮';
  确认按钮.innerHTML = '开始附魔';
  scope.ports.view.dom.on(确认按钮, 'click', () => {
    scope.check();

    const 选中装备 = 弹窗.querySelector('.可附魔.active');
    if (选中装备) {
      callEnchantmentMethod(scope, scope.item, '执行附魔', [选中装备.__物品实例, 弹窗, 选中装备]);
    } else {
      callEnchantmentEffect(scope, scope.ports.effects.getNotify(scope.actor), ['请选择要附魔物品', '错误']);
    }
  });
  弹窗.querySelector('.附魔装备容器').after(确认按钮);
}
export function addEnchantmentEquipment(scope, 弹窗) {
  scope.check();

  const 容器 = 弹窗.querySelector('.附魔装备容器');
  getActiveEquipment(scope.actor)
    .filter((v) => v != null)
    .forEach((装备) => {
      scope.check(装备);

      const 克隆元素 = callEnchantmentMethod(scope, 装备, '生成显示元素', ['装备']).cloneNode(true);
      scope.check(装备);
      克隆元素.style.margin = '-5px 0';
      克隆元素.classList.remove('active');
      克隆元素.classList.remove('hover');
      克隆元素.removeAttribute('data-quality');
      克隆元素.__物品实例 = 装备;
      克隆元素.classList.add('可附魔');
      scope.ports.view.dom.on(克隆元素, 'click', (e) => {
        scope.check(装备);

        selectEnchantmentCard(容器, 克隆元素, () => scope.check());
      });
      ['丢弃按钮', '使用按钮', '装备按钮'].forEach((className) => {
        scope.check();

        克隆元素.querySelector(`.${className} `)?.remove();
      });
      容器.appendChild(克隆元素);
    });
}
export function markEnchantmentSuccess(scope, element) {
  scope.check();
  element.classList.add('附魔成功');
  scheduleEnchantment(scope, () => element.classList.remove('附魔成功'), 1500);
}
export function beginEnchantmentClose(dialog) {
  dialog.classList.add('关闭中');
}
export function removeEnchantmentDialog(dialog) {
  dialog.remove();
}
