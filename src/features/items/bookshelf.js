/**
 * Actor-aware bookshelf interaction.
 * The shelf is a world object, while the reward and discovered-recipe writes
 * belong to the interacting actor's runtime session.
 */
export const id = 'features/items/bookshelf';

function assertActor(actor, ports) {
  if (actor == null || typeof ports?.assertActor !== 'function')
    throw new TypeError('Bookshelf interaction requires an explicit actor');
  ports.assertActor(actor);
}

function randomValue(actor, ports) {
  return Reflect.apply(ports.random(actor), undefined, []);
}

function useScrollBranch(actor, ports) {
  const availableScrolls = ports.world.getScrollPool(actor).filter((entry) => {
    const instance = Reflect.construct(entry.类, [{}]);
    return instance.是否正常物品;
  });
  if (availableScrolls.length === 0) return;

  const selected = availableScrolls[Math.floor(randomValue(actor, ports) * availableScrolls.length)];
  const scroll = Reflect.construct(selected.类, [{ 已解锁: true }]);
  if (ports.inventory.collect(actor, scroll, true)) {
    ports.effects.notify(actor, `你从书中习得了《${scroll.名称}》！`, '成功');
  } else {
    ports.effects.notify(actor, `你发现了一本《${scroll.名称}》，但背包满了！`, '错误');
    return false;
  }
}

function useRecipeBranch(actor, ports) {
  const availableRecipes = [...ports.game.getGeneratedRecipes(actor)];
  if (availableRecipes.length === 0) {
    ports.effects.notify(actor, '书架上落满了灰尘，什么也没找到。', '信息');
    return;
  }

  const selectedRecipe = availableRecipes[Math.floor(randomValue(actor, ports) * availableRecipes.length)];
  const discovered = ports.game.getDiscoveredRecipes(actor);
  if (!discovered.some((recipe) => recipe.说明 === selectedRecipe.说明)) {
    discovered.push(selectedRecipe);
    ports.effects.notify(actor, `你发现了一张配方：${selectedRecipe.说明}！`, '成功');
  } else {
    ports.effects.notify(actor, '你又读了一遍熟悉的配方，温故而知新。', '信息');
  }
}

export function useBookshelf(actor, item, ports) {
  assertActor(actor, ports);
  if (item.自定义数据.get('已使用')) {
    ports.effects.notify(actor, '书架上已经没有可读的书了。', '信息');
    return false;
  }

  if (randomValue(actor, ports) < 0.7) {
    const result = useScrollBranch(actor, ports);
    if (result === false) return false;
  } else {
    useRecipeBranch(actor, ports);
  }

  item.自定义数据.set('已使用', true);
  item.名称 = '空书架';
  item.效果描述 = '这个书架上空空如也，积满了灰尘。';
  return true;
}
