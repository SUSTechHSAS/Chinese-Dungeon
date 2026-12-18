import {
  addWrenchRule,
  changeWrenchRule,
  removeWrenchRule,
  wrenchOperations,
} from '../../features/editor/wrench-rules.js';

function createWrenchOperationSelect(rule, index, ports) {
  const select = ports.document.createElement('select');
  select.className = '操作选择';
  wrenchOperations.forEach((operation) => {
    const option = ports.document.createElement('option');
    option.value = operation.value;
    option.textContent = operation.label;
    if (operation.value === rule.操作) option.selected = true;
    select.appendChild(option);
  });
  select.onchange = (event) => {
    // The operation control edits 操作; v1535 accidentally overwrote the property path here.
    changeWrenchRule(index, '操作', () => event.target.value, ports);
    Reflect.apply(ports.effects.getRefresh(ports.actor), undefined, []);
  };
  return select;
}

function createWrenchValueInput(rule, index, key, placeholder, ports) {
  const input = ports.document.createElement('input');
  input.type = 'text';
  input.placeholder = placeholder;
  input.value = rule[key] || '';
  input.onchange = (event) => changeWrenchRule(index, key, () => event.target.value, ports);
  return input;
}

function appendWrenchValueInputs(container, rule, index, ports) {
  if (rule.操作 === 'rand') {
    const first = createWrenchValueInput(rule, index, '数值1', '最小值', ports);
    const second = createWrenchValueInput(rule, index, '数值2', '最大值', ports);
    container.appendChild(first);
    container.appendChild(second);
  } else {
    const input = createWrenchValueInput(rule, index, '数值1', '值 (true/false)', ports);
    container.appendChild(input);
  }
}

function appendWrenchRule(container, rule, index, ports) {
  const row = ports.document.createElement('div');
  row.className = '扳手规则条目';
  const property = ports.document.createElement('input');
  property.type = 'text';
  property.className = '属性输入';
  property.placeholder = '自定义.耐久';
  property.value = rule.属性;
  property.onchange = (event) => changeWrenchRule(index, '属性', () => event.target.value, ports);
  const operation = createWrenchOperationSelect(rule, index, ports);
  const values = ports.document.createElement('div');
  values.className = '数值输入';
  values.style.display = 'flex';
  values.style.gap = '2px';
  appendWrenchValueInputs(values, rule, index, ports);
  const remove = ports.document.createElement('button');
  remove.className = '删除规则按钮';
  remove.textContent = '×';
  remove.onclick = () => {
    removeWrenchRule(index, ports);
    Reflect.apply(ports.effects.getRefresh(ports.actor), undefined, []);
  };
  row.appendChild(property);
  row.appendChild(operation);
  row.appendChild(values);
  row.appendChild(remove);
  container.appendChild(row);
}

export function renderWrenchRules(ports) {
  const container = ports.document.getElementById('扳手规则容器');
  container.innerHTML = '';
  (ports.ruleSets[ports.slot] || []).forEach((rule, index) => {
    appendWrenchRule(container, rule, index, ports);
  });
}

export function initializeWrenchTool(ports) {
  const open = ports.document.getElementById('打开扳手规则按钮');
  const close = ports.document.getElementById('关闭扳手规则按钮');
  const add = ports.document.getElementById('添加扳手规则按钮');
  const overlay = ports.document.getElementById('扳手规则窗口遮罩');
  open.onclick = ports.effects.getOpen(ports.actor);
  close.onclick = ports.effects.getClose(ports.actor);
  add.onclick = () => {
    addWrenchRule(ports);
    Reflect.apply(ports.effects.getRefresh(ports.actor), undefined, []);
  };
  overlay.onclick = (event) => {
    if (event.target === overlay) Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
  };
}

function renderWrenchSlots(window, ports) {
  let container = window.querySelector('.扳手快捷槽容器');
  if (!container) {
    container = ports.document.createElement('div');
    container.className = '扳手快捷槽容器';
    window.insertBefore(container, window.firstChild.nextSibling);
  }
  container.innerHTML = '';
  const updateActive = () => {
    container.querySelectorAll('.扳手快捷槽按钮').forEach((button) => {
      button.classList.toggle('active', button.dataset.slot === ports.slot);
    });
  };
  Object.keys(ports.ruleSets).forEach((slot) => {
    const button = ports.document.createElement('button');
    button.className = '菜单按钮 扳手快捷槽按钮';
    button.dataset.slot = slot;
    button.textContent = `槽 ${slot}`;
    button.onclick = () => {
      ports.slot = slot;
      updateActive();
      Reflect.apply(ports.effects.getRefresh(ports.actor), undefined, []);
    };
    container.appendChild(button);
  });
  updateActive();
  Reflect.apply(ports.effects.getRefresh(ports.actor), undefined, []);
}

export function openWrenchPanel(ports) {
  const overlay = ports.document.getElementById('扳手规则窗口遮罩');
  overlay.style.display = 'flex';
  Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
    () => {
      overlay.classList.add('显示');
    },
  ]);
  const window = ports.document.getElementById('扳手规则窗口');
  renderWrenchSlots(window, ports);
}

export function closeWrenchPanel(ports) {
  const overlay = ports.document.getElementById('扳手规则窗口遮罩');
  overlay.classList.remove('显示');
  Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
    () => {
      overlay.style.display = 'none';
    },
    300,
  ]);
}
