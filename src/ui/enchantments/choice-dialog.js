import { createEnchantmentOption } from './panels.js';
import {
  closeMasterChoice,
  chooseMasterEnchantment,
  cancelTemporaryEnchantment,
} from '../../features/enchantments/master-workflow.js';
export function showMasterEnchantmentChoices(scope, 效果列表) {
  scope.check();

  const 遮罩 = scope.ports.view.document.createElement('div');
  遮罩.className = '重铸遮罩';
  const 弹窗 = scope.ports.view.document.createElement('div');
  弹窗.className = '重铸弹窗';
  弹窗.innerHTML = `<div class="重铸弹窗-header"><h3>选择一个附魔</h3><button class="关闭按钮" id="三选一关闭按钮">×</button></div><div id="附魔选项容器" class="重铸弹窗-items"></div>`;
  const 容器 = 弹窗.querySelector('#附魔选项容器');

  const 关闭选择界面 = () => {
    scope.check();

    closeMasterChoice(scope, 遮罩);
  };

  弹窗.querySelector('#三选一关闭按钮').onclick = 关闭选择界面;

  效果列表.forEach((效果) => {
    scope.check();

    const 按钮 = createEnchantmentOption(scope.ports.view.document, 效果.效果名);
    按钮.onclick = () => {
      scope.check();

      chooseMasterEnchantment(scope, 效果, 遮罩);
    };
    容器.appendChild(按钮);
  });
  遮罩.appendChild(弹窗);
  scope.ports.view.document.body.appendChild(遮罩);
}
/** Keep the ordinary addEventListener close and this additional onclick refund handler. */
export function configureMasterTemporaryClose(scope, temporaryScope, dialog) {
  temporaryScope.check();
  const close = dialog.querySelector('.关闭按钮');
  if (close)
    close.onclick = () => {
      temporaryScope.check();
      cancelTemporaryEnchantment(scope, temporaryScope, dialog);
    };
}
