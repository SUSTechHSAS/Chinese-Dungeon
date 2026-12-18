import { createConsentPanel } from '../consent-panel.js';

function offeringList(document, data) {
  const section = document.createElement('section');
  section.className = '许愿装备范围';
  const label = document.createElement('h4');
  label.textContent = '将随机投入其中一件（共 ' + data.items.length + ' 件）';
  const list = document.createElement('ul');
  list.tabIndex = 0;
  list.setAttribute('aria-label', '可投入的装备');
  for (const item of data.items) {
    const row = document.createElement('li');
    const icon = document.createElement('span');
    icon.textContent = item.icon;
    const name = document.createElement('span');
    name.textContent = item.name;
    row.append(icon, name);
    list.appendChild(row);
  }
  section.append(label, list);
  return section;
}

export function createWishPanel(document, data, submit) {
  return createConsentPanel(document, data, submit, {
    prefix: 'wishing-well',
    confirmText: '投入随机装备',
    cancelText: '暂不许愿',
    pendingText: '正在等待许愿结果…',
    details: offeringList,
    decorate({ confirm, cancel }) {
      confirm.classList.add('network-wish-confirm');
      cancel.classList.add('network-wish-cancel');
    },
  });
}
