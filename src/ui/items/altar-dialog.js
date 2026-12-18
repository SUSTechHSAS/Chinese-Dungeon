import { createConsentPanel } from '../consent-panel.js';

const configuration = Object.freeze({
  prefix: 'altar',
  confirmText: '确认激活',
  cancelText: '暂不激活',
  pendingText: '正在等待祭坛结果…',
});

/** The existing consent widget retains safe text, one-choice controls, focus and cleanup. */
export function createAltarDialog(document, data, submit) {
  return createConsentPanel(document, data, submit, configuration);
}
