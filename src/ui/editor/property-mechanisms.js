import { appendTextChoiceField } from './property-controls.js';
import { createPropertyField } from './property-fields.js';

export function renderPressureSwitch(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 开关类型选择 = appendTextChoiceField(session, '关联开关', ['红蓝', '绿紫'], true);

  const 激活状态行 = createPropertyField(
    session,
    '激活状态(压住)',
    目标对象.自定义数据.get('激活状态'),
    目标对象,
    true,
  );
  const 激活状态选择 = ports.document.createElement('select');

  const 复原状态行 = createPropertyField(
    session,
    '复原状态(移开)',
    目标对象.自定义数据.get('复原状态'),
    目标对象,
    true,
  );
  const 复原状态选择 = ports.document.createElement('select');

  const 更新状态选项 = () => {
    const 当前类型 = 开关类型选择.value;
    const 列表 = 当前类型 === '红蓝' ? ['红', '蓝'] : ['绿', '紫'];

    激活状态选择.innerHTML = '';
    复原状态选择.innerHTML = '';

    列表.forEach((状态) => {
      const opt = ports.document.createElement('option');
      opt.value = 状态;
      opt.textContent = 状态;
      if (状态 === 目标对象.自定义数据.get('激活状态')) opt.selected = true;
      激活状态选择.appendChild(opt);
    });

    const 复原列表 = [...列表, '不变'];
    复原列表.forEach((状态) => {
      const opt = ports.document.createElement('option');
      opt.value = 状态;
      opt.textContent = 状态;
      if (状态 === 目标对象.自定义数据.get('复原状态')) opt.selected = true;
      复原状态选择.appendChild(opt);
    });
  };

  ports.events.on(开关类型选择, 'change', 更新状态选项);

  激活状态选择.dataset.key = '激活状态';
  激活状态选择.dataset.isCustom = 'true';
  激活状态行.replaceChild(激活状态选择, 激活状态行.querySelector('input'));
  激活状态选择.style.marginLeft = 'auto';
  内容.appendChild(激活状态行);

  复原状态选择.dataset.key = '复原状态';
  复原状态选择.dataset.isCustom = 'true';
  复原状态行.replaceChild(复原状态选择, 复原状态行.querySelector('input'));
  复原状态选择.style.marginLeft = 'auto';
  内容.appendChild(复原状态行);

  更新状态选项();
}

export function renderSpawner(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const { monsters } = Reflect.apply(ports.effects.getDefinitions(ports.actor), undefined, []);
  const monsterOptions = monsters
    .map((m) => {
      const instance = new m.类({});
      return { name: instance.类型, value: m.类.name };
    })
    .filter((v, i, a) => a.findIndex((t) => t.name === v.name) === i);

  const spawnerRowContainer = ports.document.createElement('div');
  spawnerRowContainer.style.display = 'flex';
  spawnerRowContainer.style.alignItems = 'center';
  spawnerRowContainer.style.gap = '10px';

  const spawnerRow = createPropertyField(
    session,
    '生成物类名',
    目标对象.自定义数据.get('生成物类名'),
    目标对象,
    true,
  );
  const spawnerSelect = ports.document.createElement('select');
  monsterOptions.forEach((opt) => {
    const option = ports.document.createElement('option');
    option.value = opt.value;
    option.textContent = opt.name;
    if (opt.value === 目标对象.自定义数据.get('生成物类名')) option.selected = true;
    spawnerSelect.appendChild(option);
  });
  spawnerSelect.dataset.key = '生成物类名';
  spawnerSelect.dataset.isCustom = 'true';
  spawnerRow.replaceChild(spawnerSelect, spawnerRow.querySelector('input'));
  spawnerSelect.style.marginLeft = 'auto';

  const 编辑怪物按钮 = ports.document.createElement('button');
  编辑怪物按钮.textContent = '编辑';
  编辑怪物按钮.className = '菜单按钮';
  编辑怪物按钮.style.padding = '5px 10px';
  编辑怪物按钮.style.fontSize = '0.8em';

  spawnerRowContainer.appendChild(spawnerRow);
  spawnerRowContainer.appendChild(编辑怪物按钮);
  内容.appendChild(spawnerRowContainer);

  spawnerSelect.onchange = () => {
    编辑怪物按钮.disabled = !spawnerSelect.value;
  };
  编辑怪物按钮.disabled = !spawnerSelect.value;

  编辑怪物按钮.onclick = () => {
    const selectedClass = spawnerSelect.value;
    if (!目标对象.自定义数据.has('生成物配置')) {
      目标对象.自定义数据.set('生成物配置', {});
    }
    Reflect.apply(ports.effects.getOpenChildEditor(ports.actor), undefined, [
      目标对象.自定义数据,
      '生成物配置',
      {
        保存回调: () => {
          Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['怪物模板已保存', '成功']);
        },
        标题文本: `编辑 ${spawnerSelect.options[spawnerSelect.selectedIndex].text} 属性`,
        关联类名: selectedClass,
      },
    ]);
  };

  appendTextChoiceField(session, '巡逻方向', ['N', 'S', 'E', 'W'], true);
}

export function renderConveyor(session) {
  appendTextChoiceField(session, '方向', ['N', 'S', 'E', 'W'], true);
}

export function renderPatrol(session) {
  appendTextChoiceField(session, '巡逻方向', ['N', 'S', 'E', 'W'], false);
}

export function renderDetector(session) {
  const {
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  appendTextChoiceField(
    session,
    '侦测事件',
    ['玩家移动', '玩家互动', '玩家互动成功', '玩家解锁门', '玩家拾起物品', '玩家丢弃物品', '玩家死亡'],
    true,
  );

  appendTextChoiceField(session, '切换开关', ['红蓝', '绿紫'], true);

  内容.appendChild(
    createPropertyField(session, '侦测范围', 目标对象.自定义数据.get('侦测范围'), 目标对象, true),
  );
}

export function renderEmitter(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  appendTextChoiceField(session, '激发开关', ['红', '蓝', '绿', '紫'], true);

  const 代码行 = ports.document.createElement('div');
  代码行.innerHTML = `<label style="display: block; margin-bottom: 5px;">JS代码</label>`;
  const 文本区域 = ports.document.createElement('textarea');
  文本区域.value = 目标对象.自定义数据.get('JS代码') || '';
  文本区域.style.width = '100%';
  文本区域.style.minHeight = '150px';
  文本区域.dataset.key = 'JS代码';
  文本区域.dataset.isCustom = 'true';
  代码行.appendChild(文本区域);
  内容.appendChild(代码行);
}
