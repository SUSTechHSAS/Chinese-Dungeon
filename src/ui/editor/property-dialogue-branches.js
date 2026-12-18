import { addDialogueAction, renderDialogueActions } from './property-dialogue-actions.js';

function getNodeOptionsHTML(configuration, current) {
  let html = `<option value="end" ${current === 'end' || !current ? 'selected' : ''}>🔚 结束</option>`;
  configuration.forEach((node) => {
    const text = node.id.length > 15 ? node.id.substring(0, 12) + '...' : node.id;
    const selected = node.id === current ? 'selected' : '';
    html += `<option value="${node.id}" ${selected}>🔗 ${text}</option>`;
  });
  return html;
}

function createDefaultBranch(editor, configuration, node) {
  const { ports } = editor.session;
  const row = ports.document.createElement('div');
  row.style.cssText =
    'display:flex;align-items:center;gap:5px;font-size:0.85em;padding:4px;background:rgba(255,255,255,0.05);border-radius:4px;';
  const selectHTML = getNodeOptionsHTML(configuration, node.defaultNextId);
  row.innerHTML = `<span style="color:#888;">默认跳至:</span><select style="width:100px;font-size:0.5rem;background:#222;color:#fff;border:1px solid #555;border-radius:4px;">${selectHTML}</select>`;
  row.querySelector('select').onchange = (event) => {
    node.defaultNextId = event.target.value;
  };
  if (!node.defaultActions) node.defaultActions = [];
  const actions = ports.document.createElement('div');
  actions.style.display = 'inline-flex';
  renderDialogueActions(editor, node.defaultActions, actions);
  const add = ports.document.createElement('button');
  add.innerHTML = '+⚡';
  add.title = '添加默认动作';
  add.className = 'editor-btn-icon config';
  add.onclick = () => addDialogueAction(editor, node.defaultActions, actions);
  row.appendChild(actions);
  row.appendChild(add);
  return row;
}

function createTextBranch(editor, configuration, node, branch, index) {
  const { ports } = editor.session;
  const row = ports.document.createElement('div');
  row.style.cssText =
    'display:flex;align-items:center;gap:5px;font-size:0.85em;padding:4px;background:#2a2a2a;border-radius:4px;border-left:2px solid #2196f3;';
  const selectHTML = getNodeOptionsHTML(configuration, branch.nextId);
  row.innerHTML = `
                                <span>含:</span>
                                <input type="text" value="${branch.match}" style="width:50px;background:#222;color:#fff;border:none;border-bottom:1px solid #555;">
                                <span>→</span>
                                <select style="width:90px;font-size:0.5rem;background:#222;color:#fff;border:1px solid #555;border-radius:4px;">${selectHTML}</select>
                            `;
  row.querySelector('input').onchange = (event) => (branch.match = event.target.value);
  row.querySelector('select').onchange = (event) => (branch.nextId = event.target.value);
  const actions = ports.document.createElement('div');
  actions.style.display = 'inline-flex';
  if (!branch.actions) branch.actions = [];
  renderDialogueActions(editor, branch.actions, actions);
  const add = ports.document.createElement('button');
  add.innerHTML = '⚡';
  add.className = 'editor-btn-icon config';
  add.onclick = () => addDialogueAction(editor, branch.actions, actions);
  const remove = ports.document.createElement('button');
  remove.innerHTML = '×';
  remove.className = 'editor-btn-icon delete';
  remove.onclick = () => {
    node.branches.splice(index, 1);
    editor.redraw();
  };
  row.appendChild(actions);
  row.appendChild(add);
  row.appendChild(remove);
  return row;
}

function createOptionBranch(editor, configuration, node, option, index) {
  const { ports } = editor.session;
  const row = ports.document.createElement('div');
  row.style.cssText =
    'display:flex;flex-direction:column;gap:2px;padding:6px;background:#2a2a2a;border-radius:4px;border-left:2px solid #4caf50;';
  const upper = ports.document.createElement('div');
  upper.style.cssText = 'display:flex;align-items:center;gap:5px;font-size:0.85em;';
  const selectHTML = getNodeOptionsHTML(configuration, option.nextId);
  upper.innerHTML = `
                                <input type="text" value="${option.text}" placeholder="选项文本" style="flex:1;background:#222;color:#fff;border:none;border-bottom:1px solid #555;">
                                <span>→</span>
                                <select style="width:90px;font-size:0.5rem;background:#222;color:#fff;border:1px solid #555;border-radius:4px;">${selectHTML}</select>
                            `;
  upper.querySelector('input').onchange = (event) => (option.text = event.target.value);
  upper.querySelector('select').onchange = (event) => (option.nextId = event.target.value);
  const remove = ports.document.createElement('button');
  remove.innerHTML = '×';
  remove.className = 'editor-btn-icon delete';
  remove.onclick = () => {
    node.options.splice(index, 1);
    editor.redraw();
  };
  upper.appendChild(remove);
  const lower = ports.document.createElement('div');
  lower.style.cssText = 'display:flex;align-items:center;gap:5px;';
  const actions = ports.document.createElement('div');
  if (!option.actions) option.actions = [];
  renderDialogueActions(editor, option.actions, actions);
  const add = ports.document.createElement('button');
  add.innerHTML = '+⚡';
  add.className = 'editor-btn-icon config';
  add.title = '添加动作';
  add.onclick = () => addDialogueAction(editor, option.actions, actions);
  lower.appendChild(actions);
  lower.appendChild(add);
  row.appendChild(upper);
  row.appendChild(lower);
  return row;
}

function createAddBranchButton(editor, label, add) {
  const button = editor.session.ports.document.createElement('button');
  button.textContent = label;
  button.className = '菜单按钮';
  button.style.fontSize = '0.8em';
  button.style.padding = '2px';
  button.onclick = add;
  return button;
}

export function createDialogueBranches(editor, configuration, node) {
  const container = editor.session.ports.document.createElement('div');
  container.style.cssText = 'display:flex;flex-direction:column;gap:5px;';
  if (node.inputType === 'text') {
    if (!node.branches) node.branches = [];
    const defaultBranch = createDefaultBranch(editor, configuration, node);
    container.appendChild(defaultBranch);
    node.branches.forEach((branch, index) => {
      const row = createTextBranch(editor, configuration, node, branch, index);
      container.appendChild(row);
    });
    const add = createAddBranchButton(editor, '+ 关键词分支', () => {
      node.branches.push({ match: '', nextId: 'end', actions: [] });
      editor.redraw();
    });
    container.appendChild(add);
  } else {
    (node.options || []).forEach((option, index) => {
      const row = createOptionBranch(editor, configuration, node, option, index);
      container.appendChild(row);
    });
    const add = createAddBranchButton(editor, '+ 添加选项', () => {
      if (!node.options) node.options = [];
      node.options.push({ text: '新选项', nextId: 'end', actions: [] });
      editor.redraw();
    });
    container.appendChild(add);
  }
  return container;
}
