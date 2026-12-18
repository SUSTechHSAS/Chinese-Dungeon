/** Sign interaction and display rules with explicit actor/runtime capabilities. */

function requireActor(actor, ports) {
  if (!actor || typeof ports.assertActor !== 'function')
    throw new TypeError('Sign interaction requires an explicit actor');
  ports.assertActor(actor);
}

function invoke(callback, args) {
  return Reflect.apply(callback, undefined, args);
}

export function interactWithSign(actor, sign, ports) {
  requireActor(actor, ports);
  if (sign.自定义数据.get('隐藏')) return false;
  showSign(actor, sign, ports);
  return true;
}

export function showSign(actor, sign, ports) {
  requireActor(actor, ports);
  const content = sign.自定义数据.get('内容') || '';
  const form = sign.自定义数据.get('通知形式') || '弹窗';

  switch (form) {
    case '通知':
      invoke(ports.effects.getNotify(actor), [content, '信息']);
      break;
    case '日志':
      invoke(ports.effects.getLog(actor), [content, '信息']);
      break;
    case '屏显大文字': {
      const fontSize = sign.自定义数据.get('屏显字体大小') || '4rem';
      const color = sign.自定义数据.get('屏显颜色') || '#FFFFFF';
      const duration = sign.自定义数据.get('屏显持续时间') || 3000;
      invoke(ports.effects.getLargeText(actor), [content, duration, fontSize, color]);
      break;
    }
    case '弹窗':
    default: {
      let popup;
      const close = () => {
        ports.ui.closePopup(popup, () => {
          actor.attributes.允许移动--;
          actor.attributes.允许移动 = Math.max(0, actor.attributes.允许移动);
        });
        if (sign.自定义数据.get('隐藏')) {
          sign.自定义数据.set('隐藏', false);
          invoke(ports.effects.getRender(actor), []);
        }
      };
      popup = ports.ui.showPopup(content, close);
      actor.attributes.允许移动++;
      break;
    }
  }
}
