import { getEditorPotionPresets } from '../../features/editor/potion-presets.js';
import { createPropertyField } from './property-fields.js';

export function renderPotionContainer(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 药水配置 = getEditorPotionPresets(() => ports.icons);

  const 容器 = ports.document.createElement('div');
  容器.innerHTML =
    '<h5 style="margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;">药水桶设置</h5>';
  容器.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';

  const 选择行 = ports.document.createElement('div');
  选择行.style.cssText = 'display: flex; align-items: center; justify-content: space-between;';
  const 选择标签 = ports.document.createElement('label');
  选择标签.textContent = '药水类型';
  const 选择框 = ports.document.createElement('select');
  选择框.style.cssText = 'background: #333; color: #fff; border: 1px solid #555; padding: 5px; width: 150px;';

  药水配置.forEach((cfg) => {
    const opt = ports.document.createElement('option');
    opt.value = cfg.效果;
    opt.textContent = cfg.效果;
    if (cfg.效果 === 目标对象.自定义数据.get('药水效果')) opt.selected = true;
    选择框.appendChild(opt);
  });

  选择行.appendChild(选择标签);
  选择行.appendChild(选择框);
  容器.appendChild(选择行);

  const 持续行 = createPropertyField(
    session,
    '药水持续',
    目标对象.自定义数据.get('药水持续'),
    目标对象,
    true,
  );
  const 强度行 = createPropertyField(
    session,
    '药水强度',
    目标对象.自定义数据.get('药水强度'),
    目标对象,
    true,
  );

  容器.appendChild(持续行);
  容器.appendChild(强度行);

  const 应用按钮 = ports.document.createElement('button');
  应用按钮.textContent = '应用类型预设';
  应用按钮.className = '菜单按钮';
  应用按钮.style.fontSize = '0.8em';
  应用按钮.style.padding = '5px';
  应用按钮.onclick = () => {
    const 选中配置 = 药水配置.find((c) => c.效果 === 选择框.value);
    if (选中配置) {
      目标对象.自定义数据.set('药水名称', 选中配置.类名);
      目标对象.自定义数据.set('药水效果', 选中配置.效果);
      目标对象.自定义数据.set('药水颜色', 选中配置.颜色);
      目标对象.自定义数据.set('药水图标', 选中配置.图标);
      目标对象.自定义数据.set('药水持续', parseInt(选中配置.默认持续));
      目标对象.自定义数据.set('药水强度', parseInt(选中配置.默认强度));

      const 后缀 = 目标对象 instanceof ports.types.药水桶 ? '水域' : '效果';
      const 名称后缀 = 目标对象 instanceof ports.types.药水桶 ? '药水桶' : '药水弹';

      目标对象.名称 = `${选中配置.效果}${名称后缀}`;
      if (目标对象 instanceof ports.types.药水桶) {
        目标对象.效果描述 = `倒出${选中配置.效果}水域，接触者获得${选中配置.效果}效果。`;
      } else {
        目标对象.效果描述 = `爆炸后在范围内施加 ${选中配置.效果} 效果。`;
      }

      持续行.querySelector('input').value = 选中配置.默认持续;
      强度行.querySelector('input').value = 选中配置.默认强度;
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
        `已应用 ${选中配置.效果} 预设`,
        '成功',
      ]);
      Reflect.apply(ports.effects.getClose(ports.actor), undefined, []);
    }
  };
  容器.appendChild(应用按钮);
  内容.appendChild(容器);
}

export function renderJar(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 罐子标题 = ports.document.createElement('h5');
  罐子标题.textContent = '罐子内容';
  内容.appendChild(罐子标题);

  const 类型选择器 = ports.document.createElement('select');
  类型选择器.dataset.key = '内容物类型';
  ['随机', '物品', '怪物'].forEach((类型) => {
    const 选项 = ports.document.createElement('option');
    选项.value = 类型;
    选项.textContent = 类型;
    if (类型 === (目标对象.自定义数据.get('内容物类型') || '随机')) 选项.selected = true;
    类型选择器.appendChild(选项);
  });
  const 类型行 = createPropertyField(session, '内容物类型', null, 目标对象, true);
  类型行.replaceChild(类型选择器, 类型行.querySelector('input'));
  类型选择器.style.marginLeft = 'auto';
  内容.appendChild(类型行);

  const 类名选择器容器 = ports.document.createElement('div');
  const 类名选择器 = ports.document.createElement('select');
  类名选择器容器.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';
  类名选择器.dataset.key = '内容物类名';
  const 随机层数容器 = ports.document.createElement('div');
  随机层数容器.style.display = 'none';
  随机层数容器.appendChild(
    createPropertyField(session, '随机层数', 目标对象.自定义数据.get('随机层数') || 999, 目标对象, true),
  );

  const 更新类名选项 = () => {
    const 选定类型 = 类型选择器.value;
    类名选择器.innerHTML = '';
    随机层数容器.style.display = 'none';
    类名选择器容器.style.display = 'none';

    if (选定类型 === '随机') {
      随机层数容器.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';
    } else {
      类名选择器容器.style.cssText = 'display: flex; flex-direction: column; gap: 10px;';
      const 无选项 = ports.document.createElement('option');
      无选项.value = '';
      无选项.textContent = '无';
      类名选择器.appendChild(无选项);

      const 定义池 =
        选定类型 === '物品'
          ? Reflect.apply(ports.effects.getDefinitions(ports.actor), undefined, []).items
          : Reflect.apply(ports.effects.getDefinitions(ports.actor), undefined, []).monsters;
      定义池.forEach((定义) => {
        const 实例 = new 定义.类({});
        const 选项 = ports.document.createElement('option');
        选项.value = 定义.类.name;
        选项.textContent = 实例.名称 || 实例.类型;
        if (选项.value === 目标对象.自定义数据.get('内容物类名')) 选项.selected = true;
        类名选择器.appendChild(选项);
      });
    }
  };

  类型选择器.onchange = 更新类名选项;
  const 类名行 = createPropertyField(session, '内容物类名', null, 目标对象, true);
  类名行.replaceChild(类名选择器, 类名行.querySelector('input'));
  类名选择器.style.marginLeft = 'auto';
  类名选择器容器.appendChild(类名行);
  内容.appendChild(类名选择器容器);
  内容.appendChild(随机层数容器);
  更新类名选项();
}

export function renderEnchantment(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  const 临时卷轴 = new ports.types.附魔卷轴({});
  const 效果列表 = 临时卷轴.效果名.map((名称, 索引) => ({
    名称: 名称,
    函数名: 临时卷轴.附魔池[索引].name,
  }));

  const 效果选择行 = createPropertyField(session, '附魔效果', 目标对象.当前附魔效果名, 目标对象, false);
  const 效果选择器 = ports.document.createElement('select');
  效果选择器.dataset.key = '附魔效果';
  效果列表.forEach((效果) => {
    const 选项 = ports.document.createElement('option');
    选项.value = 效果.函数名;
    选项.textContent = 效果.名称;
    if (目标对象.附魔效果.name === 效果.函数名) {
      选项.selected = true;
    }
    效果选择器.appendChild(选项);
  });

  效果选择行.replaceChild(效果选择器, 效果选择行.querySelector('input'));
  效果选择器.style.marginLeft = 'auto';
  内容.appendChild(效果选择行);

  内容.appendChild(createPropertyField(session, '品质', 目标对象.品质, 目标对象));
  内容.appendChild(createPropertyField(session, '可用次数', 目标对象.可用次数, 目标对象));
}
