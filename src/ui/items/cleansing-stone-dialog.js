import { createConsentPanel } from '../consent-panel.js';

const configuration = Object.freeze({
  prefix: 'cleansing-stone',
  confirmText: '确认洗涤',
  cancelText: '暂不洗涤',
  pendingText: '正在等待处理结果…',
});

/** Single-player and network cleansing share the same consent panel and lifecycle. */
export function createCleansingStoneDialog(document, data, submit) {
  return createConsentPanel(document, data, submit, configuration);
}
