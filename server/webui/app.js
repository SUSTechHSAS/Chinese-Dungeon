const $ = (id) => document.getElementById(id);
let state,
  selected = null,
  dirty = false,
  working = false;
const notice = (text, error = false) => {
  $('notice').textContent = text;
  $('notice').classList.toggle('error', error);
};
const formatTime = (value) => (value ? new Date(value).toLocaleString('zh-CN') : '尚未保存游戏进度');
const slot = () => state.slots.find((entry) => entry.id === selected);
function confirm(title, text) {
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  const dialog = $('confirm-dialog');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true }),
  );
}
async function refresh(select = selected, overwrite = false) {
  const response = await fetch('/server/api/state');
  if (!response.ok) throw new Error('管理服务暂不可用，请确认启动器仍在运行。');
  state = await response.json();
  selected = select ?? state.active;
  if (selected !== 'new' && !state.slots.some((s) => s.id === selected && !s.trashedAt))
    selected = state.active;
  renderList();
  $('server-status').textContent =
    state.busy ?? `服务器运行中 · ${state.server.connected} 人连接 · ${state.server.rooms} 个房间 · ${state.server.tickIntervalMs} ms/回合`;
  if (!dirty || overwrite) renderForm();
}
function renderList() {
  $('save-list').replaceChildren(
    ...state.slots
      .filter((entry) => !entry.trashedAt)
      .map((entry) => {
        const button = document.createElement('button');
        button.className = 'slot' + (selected === entry.id ? ' selected' : '');
        button.textContent = entry.name;
        const small = document.createElement('small');
        small.textContent = `${entry.id === state.active ? '● 活动存档' : '○ 未启用'} · ${entry.setup.difficulty}${entry.problem ? ' · 索引异常' : ''}`;
        button.appendChild(small);
        button.onclick = () => selectSlot(entry.id);
        return button;
      }),
  );
  const trash = state.slots.filter((entry) => entry.trashedAt);
  $('trash-count').textContent = trash.length;
  $('trash-list').replaceChildren(
    ...trash.map((entry) => {
      const row = document.createElement('div'),
        text = document.createElement('span'),
        button = document.createElement('button');
      text.textContent = entry.name;
      button.textContent = '恢复';
      button.onclick = () => action('restore', { id: entry.id }, '存档已恢复。');
      row.append(text, button);
      return row;
    }),
  );
}
async function selectSlot(id) {
  if (working) return;
  if (dirty && !(await confirm('放弃未保存的配置？', '当前编辑内容尚未保存，切换后将丢弃这些修改。'))) return;
  selected = id;
  dirty = false;
  renderList();
  renderForm();
  notice('');
}
function renderForm() {
  const entry = slot(),
    fresh = selected === 'new';
  const setup = entry?.setup ?? {
    generator: 'default',
    difficulty: '标准',
    seed: null,
    dailyChallenge: false,
    settings: state.schema.presets.标准,
  };
  $('editor-title').textContent = fresh ? '创建新存档' : entry.name;
  $('active-badge').textContent =
    selected === state.active ? '当前活动存档' : fresh ? '全新的冒险' : '未启用';
  $('saved-time').textContent = fresh ? '' : formatTime(entry.savedAt);
  $('save-name').value = fresh ? '' : entry.name;
  $('difficulty').replaceChildren(...state.schema.difficulties.map((value) => new Option(value, value)));
  $('generator').value = setup.generator;
  $('difficulty').value = setup.difficulty;
  $('seed').value = setup.seed ?? '';
  $('tick-interval').value = entry?.tickIntervalMs ?? 350;
  $('daily').checked = setup.dailyChallenge;
  $('daily').disabled = Boolean(entry?.hasProgress);
  $('custom-fields').replaceChildren(
    ...state.schema.fields.map((field) => {
      const label = document.createElement('label');
      label.textContent = field.label;
      const input = document.createElement(field.type === 'select' ? 'select' : 'input');
      input.id = 'rule-' + field.key;
      if (field.type === 'select') input.append(...field.values.map((value) => new Option(value, value)));
      else input.type = field.type === 'boolean' ? 'checkbox' : 'number';
      if (field.type === 'boolean') {
        input.checked = setup.settings[field.key];
        label.className = 'check';
      } else {
        input.value = setup.settings[field.key];
        if (field.type === 'number') {
          input.min = field.min;
          input.max = field.mazeUnlimited && setup.generator === 'maze' ? field.mazeUnlimited : field.max;
          input.step = field.step ?? 1;
          input.required = true;
        }
      }
      label.appendChild(input);
      return label;
    }),
  );
  $('save-config').textContent = fresh ? '创建存档' : '保存配置';
  $('activate').hidden = fresh;
  $('activate').disabled = selected === state.active;
  $('delete-save').hidden = fresh;
  $('delete-save').disabled = selected === state.active;
  $('config-note').textContent = entry?.hasProgress
    ? '保留现有地图与角色。难度与规则在载入时生效，地图类型用于后续新楼层；种子和每日挑战已固定。修改活动存档的配置会先保存进度，再重新载入，玩家需重新连接。'
    : '新存档第一次进入时生成地图。每位玩家首次连接后单独选择职业，之后同名直接续玩。';
  if (entry?.problem) {
    $('config-note').textContent =
      `存档索引读取失败（${entry.problem}），原文件保留。请恢复私有目录的备份；其他存档仍可使用。`;
    if (selected === state.active)
      $('config-note').textContent += '当前服务器仍在运行时，可尝试“保存当前进度”重新写入索引。';
  }
  refreshControls();
  dirty = false;
}
function refreshControls() {
  const custom = $('difficulty').value === '自定义';
  $('custom-section').open = custom;
  for (const input of $('custom-fields').querySelectorAll('input,select')) input.disabled = !custom;
  $('daily').disabled = Boolean(slot()?.hasProgress);
  $('seed').disabled = Boolean(slot()?.hasProgress) || $('daily').checked;
  const rooms = $('rule-初始房间数量');
  if (rooms) rooms.max = $('generator').value === 'maze' ? 999 : 30;
}
function readSetup() {
  const difficulty = $('difficulty').value;
  const setup = {
    version: 1,
    generator: $('generator').value,
    difficulty,
    seed: $('daily').checked && !slot()?.hasProgress ? null : $('seed').value.trim() || null,
    dailyChallenge: $('daily').checked,
  };
  if (difficulty === '自定义')
    setup.settings = Object.fromEntries(
      state.schema.fields.map((field) => {
        const input = $('rule-' + field.key);
        return [
          field.key,
          field.type === 'boolean'
            ? input.checked
            : field.type === 'number'
              ? Number(input.value)
              : input.value,
        ];
      }),
    );
  return setup;
}
async function action(operation, payload, message) {
  if (working) return;
  working = true;
  const controls = [...document.querySelectorAll('button,input,select')].map((node) => [node, node.disabled]);
  for (const [node] of controls) node.disabled = true;
  notice('正在处理，请稍候…');
  try {
    const response = await fetch('/server/api/' + operation, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dungeon-Admin': state.csrf },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    const keepDraft = dirty && ['save', 'restore'].includes(operation);
    if (!keepDraft) dirty = false;
    await refresh(operation === 'create' ? result.result.id : selected, !keepDraft);
    notice(result.result?.skipped ? '当前没有新的服务器进度需要保存。' : message);
  } catch (error) {
    notice(error.message, true);
  } finally {
    working = false;
    for (const [node, disabled] of controls) if (node.isConnected) node.disabled = disabled;
    $('activate').disabled = selected === state.active;
    $('delete-save').disabled = selected === state.active;
    refreshControls();
  }
}
$('config-form').addEventListener('input', () => {
  dirty = true;
});
$('tick-interval').addEventListener('input', () => {
  dirty = true;
});
$('difficulty').onchange = () => {
  const defaults = state.schema.presets[$('difficulty').value];
  if ($('difficulty').value !== '自定义')
    for (const field of state.schema.fields) {
      const input = $('rule-' + field.key);
      if (field.type === 'boolean') input.checked = defaults[field.key];
      else input.value = defaults[field.key];
    }
  refreshControls();
  dirty = true;
};
$('generator').onchange = $('daily').onchange = () => {
  refreshControls();
  dirty = true;
};
$('new-save').onclick = () => selectSlot('new');
$('save-now').onclick = () => action('save', {}, '当前进度已保存。');
$('activate').onclick = async () => {
  if (
    await confirm(
      '切换活动存档？',
      `${dirty ? '未保存的配置修改将被放弃。' : ''}将先保存当前存档，再载入「${slot().name}」。所有玩家需重新连接服务器；新存档中的同名角色独立保存。`,
    )
  )
    await action('switch', { id: selected }, '存档已切换，可以重新连接游戏。');
};
$('delete-save').onclick = async () => {
  if (await confirm('删除存档？', `「${slot().name}」将移入回收站，之后可恢复。`))
    await action('delete', { id: selected }, '存档已移入回收站。');
};
$('config-form').onsubmit = async (event) => {
  event.preventDefault();
  const fresh = selected === 'new';
  if (
    !fresh &&
    selected === state.active &&
    !(await confirm(
      '保存配置并重新载入？',
      '服务器会先保存游戏进度，然后应用配置。在线玩家需重新连接，角色职业保持不变。',
    ))
  )
    return;
  await action(
    fresh ? 'create' : 'update',
    {
      id: selected,
      name: $('save-name').value,
      setup: readSetup(),
      tickIntervalMs: Number($('tick-interval').value),
    },
    fresh ? '存档已创建。点击“切换到此存档”开始游玩。' : '配置已保存。',
  );
};
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});
try {
  await refresh();
} catch (error) {
  notice(error.message, true);
}
setInterval(() => {
  if (!working && state && !document.hidden) void refresh().catch((error) => notice(error.message, true));
}, 5000);
