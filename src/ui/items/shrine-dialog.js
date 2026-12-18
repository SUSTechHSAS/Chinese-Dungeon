import { createConsentPanel } from '../consent-panel.js';

const defaultConfiguration = Object.freeze({
  prefix: 'shrine',
  confirmText: '确认祈愿',
  cancelText: '暂不祈愿',
  pendingText: '正在等待祈愿结果…',
});

/** Shared host/client shrine consent. No local randomness, effect picker or untrusted HTML. */
export function createShrineDialog(document, data, submit, configuration = defaultConfiguration) {
  const options =
    configuration === defaultConfiguration
      ? defaultConfiguration
      : { ...defaultConfiguration, ...configuration };
  return createConsentPanel(document, data, submit, options);
}
