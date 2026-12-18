import { appendTextChoiceField } from './property-controls.js';
import { createPropertyField } from './property-fields.js';

export function renderWallProperties(session) {
  const {
    ports,
    target: 目标对象,
    cell: 当前单元格,
    view: { content: 内容 },
  } = session;

  const 墙壁包装器 = ports.document.createElement('div');
  墙壁包装器.innerHTML = '<h5>墙壁</h5>';
  墙壁包装器.style.border = '1px solid #555';
  墙壁包装器.style.padding = '10px';
  墙壁包装器.style.borderRadius = '8px';
  ['上', '下', '左', '右'].forEach((方向) => {
    墙壁包装器.appendChild(createPropertyField(session, 方向, 当前单元格.墙壁[方向], 当前单元格.墙壁));
  });
  内容.appendChild(墙壁包装器);
  内容.appendChild(createPropertyField(session, '是否强制墙壁', 当前单元格.是否强制墙壁, 当前单元格));
  ports.editor.上次放置的背景 = 目标对象;
}

export function renderPortal(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  内容.appendChild(
    createPropertyField(session, '是否随机', 目标对象.自定义数据.get('是否随机'), 目标对象, true),
  );
  const 目标X字段 = createPropertyField(session, '目标X', 目标对象.自定义数据.get('目标X'), 目标对象, true);
  const 目标Y字段 = createPropertyField(session, '目标Y', 目标对象.自定义数据.get('目标Y'), 目标对象, true);
  内容.appendChild(目标X字段);
  内容.appendChild(目标Y字段);

  const isRandomCheckbox = 内容.querySelector('input[data-key="是否随机"]');
  const updateVisibility = () => {
    const isChecked = isRandomCheckbox.checked;
    目标X字段.style.display = isChecked ? 'none' : 'flex';
    目标Y字段.style.display = isChecked ? 'none' : 'flex';
  };
  ports.events.on(isRandomCheckbox, 'change', updateVisibility);
  updateVisibility();
}

export function renderNotice(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 内容行 = ports.document.createElement('div');
  内容行.innerHTML = `<label style="display: block; margin-bottom: 5px;">内容 (支持换行)</label>`;
  const 文本区域 = ports.document.createElement('textarea');
  文本区域.value = 目标对象.自定义数据.get('内容') || '';
  文本区域.style.width = '100%';
  文本区域.style.minHeight = '100px';
  文本区域.dataset.key = '内容';
  文本区域.dataset.isCustom = 'true';
  内容行.appendChild(文本区域);
  内容.appendChild(内容行);

  内容.appendChild(createPropertyField(session, '隐藏', 目标对象.自定义数据.get('隐藏'), 目标对象, true));

  const 形式选择 = appendTextChoiceField(session, '通知形式', ['弹窗', '通知', '日志', '屏显大文字'], true);

  const 字体大小行 = createPropertyField(
    session,
    '屏显字体大小',
    目标对象.自定义数据.get('屏显字体大小'),
    目标对象,
    true,
  );
  const 颜色行 = createPropertyField(
    session,
    '屏显颜色',
    目标对象.自定义数据.get('屏显颜色'),
    目标对象,
    true,
  );
  const 持续时间行 = createPropertyField(
    session,
    '屏显持续时间',
    目标对象.自定义数据.get('屏显持续时间'),
    目标对象,
    true,
  );

  const 颜色输入框 = 颜色行.querySelector('input');
  颜色输入框.type = 'color';
  颜色输入框.style.padding = '0';
  颜色输入框.style.width = '50px';
  颜色输入框.style.height = '30px';
  颜色输入框.style.border = 'none';

  内容.appendChild(字体大小行);
  内容.appendChild(颜色行);
  内容.appendChild(持续时间行);

  const 更新屏显字段可见性 = () => {
    const 是否可见 = 形式选择.value === '屏显大文字';
    字体大小行.style.display = 是否可见 ? 'flex' : 'none';
    颜色行.style.display = 是否可见 ? 'flex' : 'none';
    持续时间行.style.display = 是否可见 ? 'flex' : 'none';
  };

  ports.events.on(形式选择, 'change', 更新屏显字段可见性);
  更新屏显字段可见性();
}

export function renderArrow(session) {
  appendTextChoiceField(session, '方向', ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], true);
}

export function renderCheckpoint(session) {
  const {
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  内容.appendChild(createPropertyField(session, '目标X', 目标对象.自定义数据.get('目标X'), 目标对象, true));
  内容.appendChild(createPropertyField(session, '目标Y', 目标对象.自定义数据.get('目标Y'), 目标对象, true));
}

export function renderPulser(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 状态行 = createPropertyField(
    session,
    '监测状态',
    目标对象.自定义数据.get('监测状态'),
    目标对象,
    true,
  );
  const 状态选择 = ports.document.createElement('select');
  ['红', '蓝', '绿', '紫'].forEach((状态) => {
    const 选项 = ports.document.createElement('option');
    选项.value = 状态.toLowerCase();
    选项.textContent = 状态;
    if (选项.value === 目标对象.自定义数据.get('监测状态')) 选项.selected = true;
    状态选择.appendChild(选项);
  });
  状态选择.dataset.key = '监测状态';
  状态选择.dataset.isCustom = 'true';
  状态行.replaceChild(状态选择, 状态行.querySelector('input'));
  状态选择.style.marginLeft = 'auto';
  内容.appendChild(状态行);
  内容.appendChild(
    createPropertyField(session, '脉冲范围', 目标对象.自定义数据.get('脉冲范围'), 目标对象, true),
  );
  内容.appendChild(
    createPropertyField(session, '脉冲冷却', 目标对象.自定义数据.get('脉冲冷却'), 目标对象, true),
  );
}

export function renderDirectFields(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  for (const 键 in 目标对象) {
    if (
      Object.hasOwnProperty.call(目标对象, 键) &&
      ['string', 'number', 'boolean'].includes(typeof 目标对象[键])
    ) {
      if (
        键 === 'id' ||
        键 === '已连接' ||
        键 === 'x' ||
        键 === 'y' ||
        键 === '是否强制墙壁' ||
        键 === '材质' ||
        键 === '掉落物' ||
        键 === '巡逻方向' ||
        键 === '激活状态' ||
        键 === '复活状态' ||
        键 === '关联开关'
      )
        continue;
      let 控件 = createPropertyField(session, 键, 目标对象[键], 目标对象);
      if (控件) 内容.appendChild(控件);
    }
  }
  if (目标对象 instanceof ports.types.物品) {
    内容.appendChild(createPropertyField(session, '材质', 目标对象.材质, 目标对象));
  }
}

export function renderDoorProperties(session) {
  const {
    ports,
    target: 目标对象,
    cell: 当前单元格,
    view: { content: 内容 },
  } = session;

  内容.appendChild(createPropertyField(session, '关联房间ID', 目标对象.房间ID, 目标对象));

  内容.appendChild(createPropertyField(session, '颜色索引', 当前单元格.颜色索引, 目标对象));
  const hr = ports.document.createElement('hr');
  hr.style.borderColor = '#444';
  内容.appendChild(hr);

  const oneWayTitle = ports.document.createElement('h5');
  oneWayTitle.textContent = '单向门设置';
  内容.appendChild(oneWayTitle);

  const isOneWayCheckbox = createPropertyField(session, 'isOneWay', 当前单元格.isOneWay, 当前单元格);
  const oneWayDirectionSelect = createPropertyField(
    session,
    'oneWayAllowedDirection',
    当前单元格.oneWayAllowedDirection,
    当前单元格,
  );

  内容.appendChild(isOneWayCheckbox);
  内容.appendChild(oneWayDirectionSelect);

  const checkboxInput = isOneWayCheckbox.querySelector('input[type="checkbox"]');
  const selectContainer = oneWayDirectionSelect;

  selectContainer.style.display = checkboxInput.checked ? 'flex' : 'none';
  ports.events.on(checkboxInput, 'change', () => {
    selectContainer.style.display = checkboxInput.checked ? 'flex' : 'none';
  });
}

export function renderKeyProperties(session) {
  const {
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  内容.appendChild(
    createPropertyField(session, '对应门ID', 目标对象.自定义数据.get('对应门ID'), 目标对象, true),
  );
  内容.appendChild(
    createPropertyField(session, '地牢层数', 目标对象.自定义数据.get('地牢层数'), 目标对象, true),
  );
  内容.appendChild(createPropertyField(session, '颜色索引', 目标对象.颜色索引, 目标对象, false));
}

export function renderCustomFields(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 自定义标题 = ports.document.createElement('h5');
  自定义标题.textContent = '自定义数据';
  自定义标题.style.marginTop = '15px';
  内容.appendChild(自定义标题);
  目标对象.自定义数据.forEach((值, 键) => {
    if (['string', 'number', 'boolean'].includes(typeof 值)) {
      if (
        ![
          '对应门ID',
          '地牢层数',
          '内容物类型',
          '内容物类名',
          '随机层数',
          '是否随机',
          '目标X',
          '目标Y',
          '自定义奖励',
          '方向',
          '巡逻方向',
          '监测状态',
          '脉冲范围',
          '脉冲冷却',
        ].includes(键)
      ) {
        if (键 === '生成物类名' && 目标对象 instanceof ports.types.刷怪笼) return;
        内容.appendChild(createPropertyField(session, 键, 值, 目标对象, true));
      }
    }
  });
}
