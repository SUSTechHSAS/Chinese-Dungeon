import { createPropertyField } from './property-fields.js';
import { createRewardListEditor } from './property-lists.js';
import { sortPropertyItemPool } from './property-list-controls.js';

export function renderRoomProperties(session) {
  const {
    ports,
    target: 目标对象,
    locked: 是上锁房间,
    view: { content: 内容 },
  } = session;

  内容.appendChild(createPropertyField(session, 'id', 目标对象.id, 目标对象));
  内容.appendChild(createPropertyField(session, '名称', 目标对象.名称, 目标对象));
  内容.appendChild(createPropertyField(session, '类型', 目标对象.类型, 目标对象));
  内容.appendChild(createPropertyField(session, '已探索', 目标对象.已探索 || false, 目标对象));
  内容.appendChild(createPropertyField(session, '是否上锁', 是上锁房间, 目标对象, false, 'isLockedFlag'));
  内容.appendChild(createPropertyField(session, '颜色索引', 目标对象.颜色索引 || 0, 目标对象));
  const 挑战设置容器 = ports.document.createElement('div');
  挑战设置容器.innerHTML =
    '<h5 style="margin-top: 15px; border-top: 1px solid #444; padding-top: 10px;">挑战房间属性</h5>';
  if (目标对象?.挑战状态?.当前波次 === undefined)
    目标对象.挑战状态 = {
      进行中: false,
      已完成: false,
      当前波次: 0,
      总波次: 5,
      波次最大回合数: 30,
      波次当前回合数: 0,
      波次内怪物: [],
      原始门数据: [],
      挑战怪物层级: 1,
    };

  const 挑战状态 = 目标对象.挑战状态 || {};
  const 总波次 = 挑战状态.总波次 ?? 5;
  const 波次最大回合数 = 挑战状态.波次最大回合数 ?? 30;
  const 挑战怪物层级 = 挑战状态.挑战怪物层级 ?? 1;

  挑战设置容器.appendChild(createPropertyField(session, '总波次', 总波次, 目标对象, false, '挑战状态'));
  挑战设置容器.appendChild(
    createPropertyField(session, '波次最大回合数', 波次最大回合数, 目标对象, false, '挑战状态'),
  );
  挑战设置容器.appendChild(
    createPropertyField(session, '挑战怪物层级', 挑战怪物层级, 目标对象, false, '挑战状态'),
  );

  const 怪物池容器 = ports.document.createElement('div');
  怪物池容器.innerHTML =
    '<p style="margin: 10px 0 5px 0; font-size: 0.9em; color: #ccc;">候选怪物 (默认使用层级生成)</p>';
  怪物池容器.style.cssText =
    'display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px;';

  const 默认怪物层级 = 挑战怪物层级 === -1 ? (ports.world.当前层数 ?? 0) : 挑战怪物层级;
  const 默认池 = new Set(
    ports.world.怪物池['上锁房间'].filter((m) => m.最小层 <= 默认怪物层级).map((cfg) => cfg.类.name),
  );
  const 当前候选怪物池 = new Set(挑战状态.候选怪物池 || 默认池);
  const { monsters: allMonsters } = Reflect.apply(ports.effects.getDefinitions(ports.actor), undefined, []);

  allMonsters.forEach((def) => {
    const 怪物实例 = new def.类({ 玩家放置: true });
    const 包装 = ports.document.createElement('div');
    包装.style.display = 'flex';
    包装.style.alignItems = 'center';
    const 复选框 = ports.document.createElement('input');
    复选框.type = 'checkbox';
    复选框.id = `monster-check-${怪物实例.类型}`;
    复选框.dataset.className = def.类.name;
    复选框.checked = 当前候选怪物池.has(def.类.name);
    const 标签 = ports.document.createElement('label');
    标签.htmlFor = 复选框.id;
    标签.textContent = 怪物实例.类型;
    标签.style.marginLeft = '5px';
    包装.appendChild(复选框);
    包装.appendChild(标签);
    怪物池容器.appendChild(包装);
  });
  挑战设置容器.appendChild(怪物池容器);

  内容.appendChild(挑战设置容器);
}

export function renderRoomRewards(session) {
  const {
    ports,
    target: 目标对象,
    view: { content: 内容 },
  } = session;

  let 读取奖励函数 = null;
  if (!目标对象.自定义奖励) {
    目标对象.自定义奖励 = [];
  }
  if (目标对象.类型 === '隐藏推箱子房间' || 目标对象.类型 === '隐藏解谜棋盘') {
    const { items: allItems } = Reflect.apply(ports.effects.getDefinitions(ports.actor), undefined, []);
    const itemPool = allItems.filter((def) => {
      try {
        return new def.类({}).是否正常物品;
      } catch (e) {
        return false;
      }
    });
    sortPropertyItemPool(itemPool);

    读取奖励函数 = createRewardListEditor(
      session,
      内容,
      '自定义奖励',
      目标对象.自定义奖励,
      itemPool,
      目标对象,
    );
  }
  return 读取奖励函数;
}
