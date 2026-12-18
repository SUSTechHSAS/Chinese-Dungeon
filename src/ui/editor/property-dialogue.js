import { createDialogueBranches } from './property-dialogue-branches.js';

function createDialogueHeader(editor, configuration, node, index) {
  const { ports } = editor.session;
  const header = ports.document.createElement('div');
  header.style.cssText =
    'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #333;padding-bottom:5px;';
  const idArea = ports.document.createElement('div');
  idArea.innerHTML = `<span style="color:#888;font-size:0.85em;font-weight:bold;">ID:</span> <input type="text" value="${node.id}" style="width:160px;background:transparent;border:none;border-bottom:1px solid #555;color:#4caf50;font-family:monospace;text-align:center;">`;
  idArea.querySelector('input').onchange = (event) => {
    node.id = event.target.value;
    editor.redraw();
  };
  const remove = ports.document.createElement('button');
  remove.innerHTML = '×';
  remove.className = 'editor-btn-icon delete';
  remove.title = '删除节点';
  remove.onclick = () => {
    Reflect.apply(ports.effects.getConfirmDialog(ports.actor), undefined, [
      '确定要删除这个对话节点吗？',
      () => {
        configuration.splice(index, 1);
        editor.redraw();
      },
    ]);
  };
  header.appendChild(idArea);
  header.appendChild(remove);
  return header;
}

function createDialogueText(editor, node) {
  const text = editor.session.ports.document.createElement('textarea');
  text.value = node.text;
  text.placeholder = 'NPC说的话... (支持HTML标签)';
  text.style.cssText =
    'width:100%;height:50px;background:#222;color:#eee;border:1px solid #444;border-radius:4px;padding:5px;margin-bottom:8px;resize:vertical;font-size:0.9em;';
  text.onchange = (event) => {
    node.text = event.target.value;
  };
  return text;
}

function createDialogueType(editor, node) {
  const { ports } = editor.session;
  const row = ports.document.createElement('div');
  row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;';
  const select = ports.document.createElement('select');
  select.style.cssText =
    'background:#333;color:#fff;border:1px solid #555;padding:2px 5px;border-radius:4px;font-size:0.85em;';
  select.innerHTML = '<option value="options">选项分支</option><option value="text">玩家输入</option>';
  select.value = node.inputType || 'options';
  select.onchange = (event) => {
    node.inputType = event.target.value;
    if (node.inputType === 'text') {
      delete node.options;
      if (!node.branches) node.branches = [];
      if (!node.defaultNextId) node.defaultNextId = 'end';
    } else {
      delete node.branches;
      delete node.defaultNextId;
      if (!node.options) node.options = [];
    }
    editor.redraw();
  };
  row.appendChild(ports.document.createTextNode('交互模式: '));
  row.appendChild(select);
  return row;
}

function createDialogueNode(editor, configuration, node, index) {
  const section = editor.session.ports.document.createElement('div');
  section.className = 'editor-section';
  const header = createDialogueHeader(editor, configuration, node, index);
  section.appendChild(header);
  const text = createDialogueText(editor, node);
  section.appendChild(text);
  const type = createDialogueType(editor, node);
  section.appendChild(type);
  const branches = createDialogueBranches(editor, configuration, node);
  section.appendChild(branches);
  return section;
}

function redrawDialogueNodes(editor) {
  editor.list.innerHTML = '';
  const configuration = editor.session.target.自定义数据.get('对话配置');
  configuration.forEach((node, index) => {
    const section = createDialogueNode(editor, configuration, node, index);
    editor.list.appendChild(section);
  });
}

function createDialogueFooter(editor) {
  const { ports } = editor.session;
  const footer = ports.document.createElement('div');
  footer.style.marginTop = '10px';
  const add = ports.document.createElement('button');
  add.textContent = '+ 新增对话节点';
  add.className = '菜单按钮';
  add.style.width = '100%';
  add.style.fontSize = '0.8rem';
  add.onclick = () => {
    const configuration = editor.session.target.自定义数据.get('对话配置');
    configuration.push({
      id: 'node' + Reflect.apply(ports.effects.getNow(ports.actor), undefined, []).toString().slice(-3),
      text: '...',
      inputType: 'options',
      options: [],
    });
    editor.redraw();
    Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
      () => editor.list.lastElementChild?.scrollIntoView({ behavior: 'smooth' }),
      100,
    ]);
  };
  footer.appendChild(add);
  return footer;
}

/** The caller owns NPC classification; this view owns the live dialogue draft. */
export function renderDialogueProperties(session) {
  const container = session.ports.document.createElement('div');
  container.style.cssText =
    'display:flex;flex-direction:column;gap:10px;max-height:60vh;overflow-y:auto;padding-right:5px;';
  const { items } = Reflect.apply(session.ports.effects.getDefinitions(session.ports.actor), undefined, []);
  const list = session.ports.document.createElement('div');
  const editor = { session, items, list, redraw: null };
  editor.redraw = () => redrawDialogueNodes(editor);
  const footer = createDialogueFooter(editor);
  container.appendChild(list);
  container.appendChild(footer);
  session.view.content.appendChild(container);
  editor.redraw();
}
