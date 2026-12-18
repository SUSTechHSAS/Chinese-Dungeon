function notificationContainer(document) {
  return document.querySelector('.通知容器') || document.createElement('div');
}

/** Own notification DOM lookup while resolving the current document on every port access. */
export function createNotificationElementPorts(getDocument) {
  return {
    get document() {
      return getDocument();
    },
    querySelector: (selector) => getDocument().querySelector(selector),
    createElement: (tag) => getDocument().createElement(tag),
    getElementById: (id) => getDocument().getElementById(id),
    bodyContains: (element) => getDocument().body.contains(element),
  };
}

export function hideNotification(notification, ports) {
  if (!notification || !notification.parentElement) return;

  notification.classList.add('离场');
  ports.on(notification, 'animationend', () => {
    notification.remove();

    const container = ports.querySelector('.通知容器');
    if (container && container.children.length === 0) {
      container.remove();
    }
  });
}

/** Entries kept in the log panel; 日志历史 keeps the full history. */
export const MAX_LOG_PANEL_ENTRIES = 300;
const pendingLogScrolls = new WeakSet();

export function addNotificationLog(content, type = '信息', ports) {
  const timestamp = ports.timestamp();
  const entry = ports.createElement('div');
  entry.className = `日志条目 ${type}`;
  entry.innerHTML = `<span class="日志时间">[${timestamp}]</span> ${content}`;

  const log = ports.getElementById('logContent');
  log.appendChild(entry);
  if (ports.requestFrame) {
    // v1535 kept every entry in the panel and smooth-scrolled to each one as it arrived. In combat
    // that is several forced layouts per step over an ever-growing panel, which stalled held-key
    // movement and grew worse over a long session. The panel keeps the newest entries and scrolls
    // once per frame to the latest (bugfix audit log-panel-cost).
    while (log.childElementCount > MAX_LOG_PANEL_ENTRIES) log.firstElementChild.remove();
    if (!pendingLogScrolls.has(log)) {
      pendingLogScrolls.add(log);
      ports.requestFrame(() => {
        pendingLogScrolls.delete(log);
        log.lastElementChild?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  } else entry.scrollIntoView({ behavior: 'smooth' });
  ports.pushHistory({ 时间戳: timestamp, 内容: content, 类型: type });
}

export function renderNotification(content, type = '信息', force = false, duration = 1500, ports) {
  const container = notificationContainer(ports.document);
  if (!ports.bodyContains(container)) {
    container.className = '通知容器';
    ports.document.body.appendChild(container);
  }

  const maxVisible = 2;
  while (container.children.length >= maxVisible) {
    const removable = Array.from(container.children).find((entry) => !entry.classList.contains('持久'));
    if (removable) {
      ports.clearTimeout(removable._timer);
      removable.remove();
    } else {
      ports.warn('无法显示新通知，因为所有可见通知都是持久性的。');
      return;
    }
  }

  const iconMap = {
    信息: 'ℹ️',
    成功: ports.icons.成功,
    警告: '⚠️',
    错误: ports.icons.错误,
  };
  const notification = ports.createElement('div');
  notification.className = `通知条目 ${type}`;
  if (force) notification.classList.add('持久');

  notification.innerHTML = `
\t\t\t    <span class="通知图标">${iconMap[type]}</span>
\t\t\t    <span class="通知内容">${content}</span>
\t\t\t    <button class="关闭按钮">×</button>
\t\t\t`;

  ports.on(notification.querySelector('.关闭按钮'), 'click', () => {
    if (notification._timer) ports.clearTimeout(notification._timer);
    ports.hide(notification);
  });

  notification._timer = ports.setTimeout(() => ports.hide(notification), duration);
  ports.on(notification, 'mouseenter', () => ports.clearTimeout(notification._timer));
  ports.on(notification, 'mouseleave', () => {
    notification._timer = ports.setTimeout(() => ports.hide(notification), duration);
  });

  container.appendChild(notification);
}

export function toggleNotificationCollection(ports) {
  const visible = !ports.isVisible();
  ports.setVisible(visible);
  const button = ports.querySelector('#设置菜单 button:nth-child(2)');
  if (visible) {
    button.innerHTML = '收纳通知';
    ports.show('已重新显示通知', '信息');
    button.textContent = '收纳通知';
  } else {
    button.innerHTML = '显示通知';
    ports.show('已将通知收纳入日志中', '信息');
    button.textContent = '显示通知';
  }
}
