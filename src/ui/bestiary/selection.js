/**
 * ui/bestiary/selection
 * Partition-selection window: DOM construction, ordered interaction and the open/close
 * transitions. Catalog size and mode switches come from the feature session.
 */
import { beginBestiaryPartitionSelection } from '../../features/bestiary/session.js';
import { planBestiaryPartitions } from '../../features/bestiary/partition.js';
import { bestiarySelectionStyles } from './styles.js';

export function bindBestiarySelectionButton({ dom, on, button, getOpenRule }) {
  return Reflect.apply(on, dom, [
    button,
    'click',
    () => {
      Reflect.apply(getOpenRule(), undefined, []);
    },
  ]);
}

export function openBestiaryPartitionSelection(ports) {
  beginBestiaryPartitionSelection(ports);

  ports.view.主菜单容器.style.opacity = 0;
  ports.view.主菜单容器.style.pointerEvents = 'none';
  ports.document.body.classList.remove('游戏进行中');

  const itemCount = ports.game.所有物品定义.length;
  const monsterCount = ports.world.所有怪物定义.length;
  const totalEntries = itemCount + monsterCount;
  const { entriesPerPartition, partitionCount } = planBestiaryPartitions(totalEntries, ports.world.地牢大小);

  const overlay = ports.document.getElementById('图鉴分区选择遮罩');
  const windowElement = ports.document.getElementById('图鉴分区选择窗口');
  const listContainer = ports.document.getElementById('图鉴分区列表容器');
  const closeButton = ports.document.getElementById('关闭图鉴选择按钮');

  listContainer.innerHTML = '';

  if (partitionCount === 0) {
    listContainer.innerHTML = bestiarySelectionStyles.emptyStateMarkup;
  } else {
    for (let i = 0; i < partitionCount; i++) {
      const partitionButton = ports.document.createElement('button');
      partitionButton.className = '菜单按钮';
      partitionButton.style.minWidth = bestiarySelectionStyles.partitionButtonMinWidth;
      partitionButton.textContent = `图鉴分区 ${i + 1}`;
      partitionButton.onclick = () => {
        Reflect.apply(ports.effects.getCloseSelection(ports.actor), undefined, []);
        Reflect.apply(ports.effects.getInitializeCanvas(ports.actor), undefined, []);
        if (ports.game.已初始化 > 0)
          Reflect.apply(ports.effects.getInitializeEquipment(ports.actor), undefined, []);
        if (ports.game.已初始化 > 0)
          Reflect.apply(ports.effects.getInitializeInventory(ports.actor), undefined, []);
        Reflect.apply(ports.effects.getEnterDungeon(ports.actor), undefined, [i, entriesPerPartition]);
      };
      listContainer.appendChild(partitionButton);
    }
  }

  closeButton.onclick = ports.effects.getCloseSelection(ports.actor);

  overlay.style.display = 'block';
  windowElement.style.opacity = 0;
  windowElement.style.transform = bestiarySelectionStyles.windowHiddenTransform;
  Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [
    () => {
      windowElement.style.transition = bestiarySelectionStyles.windowTransition;
      windowElement.style.opacity = 1;
      windowElement.style.transform = bestiarySelectionStyles.windowShownTransform;
    },
  ]);
}

export function closeBestiaryPartitionSelection(ports) {
  const overlay = ports.document.getElementById('图鉴分区选择遮罩');
  const windowElement = ports.document.getElementById('图鉴分区选择窗口');
  if (!overlay || !windowElement || overlay.style.display === 'none') return;

  windowElement.style.transition = bestiarySelectionStyles.windowTransition;
  windowElement.style.opacity = 0;
  windowElement.style.transform = bestiarySelectionStyles.windowHiddenTransform;
  Reflect.apply(ports.effects.getSetTimeout(ports.actor), undefined, [
    () => {
      overlay.style.display = 'none';

      if (ports.game.游戏状态 === '图鉴选择') {
        Reflect.apply(ports.effects.getShowMainMenu(ports.actor), undefined, []);
      }
    },
    300,
  ]);
}
