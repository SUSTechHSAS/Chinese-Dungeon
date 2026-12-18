import { escapeText } from './text.js';
import { createConsentPanel } from './consent-panel.js';
import { createFeePanel } from './dialogue/fee-panel.js';
import { createWishPanel } from './items/wish-panel.js';

function showChoice(document, message, onConfirm, options) {
  const { kind, title, items } = options;
  const data = { title, message, items };
  let view;
  const choose = (accept) => {
    if (!view) return false;
    if (!accept) {
      view.remove();
      return true;
    }
    if (options.request) {
      if (onConfirm() === false) return false;
      view.remove();
    } else {
      view.remove();
      onConfirm();
    }
    return true;
  };
  if (kind === 'fee') view = createFeePanel(document, data, choose);
  else if (kind === 'wish') view = createWishPanel(document, data, choose);
  else
    view = createConsentPanel(document, data, choose, {
      prefix: 'request',
      confirmText: '确认',
      cancelText: '取消',
      pendingText: '正在提交…',
    });
  return view;
}

/**
 * Own the confirmation dialog DOM lifecycle over explicit UI ports.
 * Runtime state and platform functions are supplied by the application adapter.
 */
export function showConfirmationDialog(ports, message, onConfirm, options) {
  const document = ports.document;
  if (document.querySelector('.确认对话框遮罩')) return;

  message = message.replace(/<br\s*\/?\s*>/gi, '\n');
  if (options) return showChoice(document, message, onConfirm, options);
  message = escapeText(message);
  const confirmationOverlay = document.createElement('div');
  confirmationOverlay.className = '确认对话框遮罩';
  if (ports.commandLineMode) {
    confirmationOverlay.innerHTML = `
            <div class="确认对话框">
                <h3>[ 确认操作 ]</h3>
                <pre style="margin: 15px 0 25px 0; white-space: pre-wrap;">${message}</pre>
                <div class="确认按钮容器">
                    <button class="确认按钮 确认按钮-确认">[ 确认 ]</button>
                    <button class="确认按钮 确认按钮-取消">[ 取消 ]</button>
                </div>
            </div>
        `;
  } else {
    confirmationOverlay.innerHTML = `
						<div class="确认对话框">
							<h3>确认操作</h3>
							<p>${message.replace(/\n/g, '<br>')}</p>
							<div class="确认按钮容器">
								<button class="确认按钮 确认按钮-确认">确认</button>
								<button class="确认按钮 确认按钮-取消">取消</button>
							</div>
						</div>
					`;
  }
  document.body.appendChild(confirmationOverlay);

  let closed = false;
  const closeDialog = () => {
    if (closed) return false;
    closed = true;
    confirmationOverlay.style.opacity = '0';
    ports.setTimeout.call(void 0, () => confirmationOverlay.remove(), 300);
    return true;
  };

  confirmationOverlay.querySelector('.确认按钮-确认').onclick = () => {
    if (closeDialog() && typeof onConfirm === 'function') onConfirm();
  };
  confirmationOverlay.querySelector('.确认按钮-取消').onclick = closeDialog;
}
