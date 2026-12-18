import { createConsentPanel } from '../consent-panel.js';

export function createFeePanel(document, data, submit) {
  return createConsentPanel(document, data, submit, {
    prefix: 'fee-npc',
    confirmText: data.confirmText || '确认',
    cancelText: '取消',
    pendingText: '正在等待确认…',
    decorate({ dialog, confirm, cancel }) {
      if (!data.network) return;
      dialog.classList.add('network-dialogue-panel');
      confirm.classList.add('network-dialogue-choice');
      confirm.dataset.choiceId = 'accept';
      cancel.classList.add('network-dialogue-cancel');
    },
  });
}
