import {
  createSubpropertySession,
  visitSubpropertyFields,
  readSubpropertyValue,
  commitSubpropertySession,
} from '../../features/editor/subproperty-session.js';

function createSubpropertyField(ports, key, value, custom) {
  const wrapper = ports.document.createElement('div');
  wrapper.style.cssText =
    'margin-bottom: 10px; display: flex; align-items: center; justify-content: space-between;';
  const label = ports.document.createElement('label');
  label.textContent = key;
  label.style.marginRight = '10px';
  wrapper.appendChild(label);
  const input = ports.document.createElement('input');
  if (typeof value === 'boolean') {
    input.type = 'checkbox';
    input.checked = value;
  } else if (typeof value === 'number') {
    input.type = 'number';
    input.value = value;
    input.style.width = '100px';
  } else {
    input.type = 'text';
    input.value = value;
    input.style.width = '150px';
  }
  input.style.marginLeft = 'auto';
  input.dataset.key = key;
  input.dataset.isCustom = custom;
  wrapper.appendChild(input);
  return wrapper;
}

function readSubpropertyForm(content) {
  const configuration = {},
    customData = {};
  content.querySelectorAll('input, select').forEach((input) => {
    const key = input.dataset.key;
    const custom = input.dataset.isCustom === 'true';
    const value = readSubpropertyValue(
      () => input.type,
      () => input.value,
      () => input.checked,
    );
    if (custom) customData[key] = value;
    else configuration[key] = value;
  });
  return { configuration, customData };
}

/** Each opening captures its controls and target; subsequent construction reads live ports. */
export function openSubpropertyEditor(ports, parent, key, options = {}) {
  const { 索引: index, 保存回调: onSave, 标题文本: titleText, 关联类名: className } = options;
  const overlay = ports.document.getElementById('子编辑器属性面板遮罩');
  const title = ports.document.getElementById('子属性面板标题');
  const content = ports.document.getElementById('子属性面板内容');
  const save = ports.document.getElementById('保存子属性按钮');
  const closeButton = ports.document.getElementById('关闭子属性面板按钮');
  const session = createSubpropertySession(ports, parent, key, index, className);
  if (!session) return;
  title.textContent = titleText || `编辑 ${session.instance.名称 || session.instance.类型}`;
  content.innerHTML = '';
  visitSubpropertyFields(
    ports,
    session,
    (fieldKey, readValue, custom) =>
      content.appendChild(createSubpropertyField(ports, fieldKey, readValue(), custom)),
    () => {
      const heading = ports.document.createElement('h5');
      heading.textContent = '自定义数据';
      heading.style.marginTop = '15px';
      content.appendChild(heading);
    },
  );
  const close = () => {
    overlay.style.display = 'none';
  };
  closeButton.onclick = close;
  overlay.onclick = (event) => {
    if (event.target === overlay) close();
  };
  save.onclick = () => {
    const { configuration, customData } = readSubpropertyForm(content);
    commitSubpropertySession(session, configuration, customData);
    if (typeof onSave === 'function') Reflect.apply(onSave, undefined, []);
    close();
  };
  overlay.style.display = 'block';
}
