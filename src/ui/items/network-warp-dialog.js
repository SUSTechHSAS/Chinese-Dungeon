import { createConsentPanel } from '../consent-panel.js';

export function createNetworkWarpDialog(document, data, submit) {
  return createConsentPanel(document, data, submit, {
    prefix: 'warp',
    confirmText: '确认传送',
    cancelText: '留在这里',
    pendingText: '正在等待传送…',
  });
}
