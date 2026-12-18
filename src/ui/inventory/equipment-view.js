import { roundDurability } from '../../features/items/durability.js';
import { clampEquipmentPage } from '../../features/inventory/equipment-page.js';
const activeSlides = new WeakMap();
/**
 * ui/inventory/equipment-view
 * One equipment page of slot DOM: clone the item's display element, attach durability, cooldown,
 * scroll and pet labels, or clear the slot. Ordering below mirrors the original loop.
 */

function addTorchDurabilityLabel(displayElement, item, ports) {
  const Torch = ports.types.火把;
  if (!Torch || !(item instanceof Torch) || !item.自定义数据.has('耐久') || !item.自定义数据.has('原耐久'))
    return;

  let label = displayElement.querySelector('.耐久标签');
  if (!label) {
    label = ports.document.createElement('div');
    label.className = '耐久标签';
    displayElement.appendChild(label);
  }

  label.textContent = `耐久:${roundDurability(item.自定义数据.get('耐久'))}`;
}

/** Every slot in the current page is rebuilt; the loop bounds are re-read each iteration. */
export function renderEquipmentSlots(ports) {
  for (
    let i = 1 + (ports.displayedPage ?? ports.actor.equipmentPage) * ports.actor.equipmentPageSize;
    i <=
    ports.actor.equipmentPageSize +
      (ports.displayedPage ?? ports.actor.equipmentPage) * ports.actor.equipmentPageSize;
    i++
  ) {
    const 槽位 = ports.document.getElementById(`装备槽${((i - 1) % ports.actor.equipmentPageSize) + 1}`);
    if (!槽位) continue;
    槽位.classList.remove('editor-selected-slot');
    const 装备物品 = ports.actor.equipment.get(i);
    ports.bindTargetSlot?.(ports.actor, 槽位, 装备物品?.是否隐藏 ? null : 装备物品);

    if (装备物品 && !装备物品.是否隐藏) {
      const 显示元素 = 装备物品.生成显示元素('装备');
      addTorchDurabilityLabel(显示元素, 装备物品, ports);
      const 克隆元素 = 显示元素.cloneNode(true);
      if (ports.window.outerWidth < 770) {
        克隆元素.style.transform = 'scale(0.55)';
      }
      克隆元素.classList.remove('active');
      克隆元素.classList.remove('hover');
      克隆元素.__物品实例 = 装备物品;
      克隆元素.removeAttribute('data-quality');

      ['丢弃按钮', '使用按钮', '装备按钮', '上屏按钮'].forEach((className) => {
        克隆元素.querySelector(`.${className}`)?.remove();
      });

      // A weapon on cooldown (or already masked) keeps its mask and skips the normal path.
      if (
        装备物品 instanceof ports.types.武器类 &&
        (装备物品.自定义数据.get('冷却剩余') > 0 || 槽位.querySelector(`.冷却遮罩`))
      ) {
        if (槽位.innerHTML === '' || 槽位?.firstChild?.__物品实例 !== 装备物品) {
          槽位.innerHTML = '';
          if (!(装备物品 instanceof ports.types.追踪风弹)) {
            const 耐久标签 = ports.document.createElement('div');
            耐久标签.className = '耐久标签';
            耐久标签.textContent = `耐久:${roundDurability(装备物品.自定义数据.get('耐久'))}`;
            克隆元素.appendChild(耐久标签);
            槽位.appendChild(克隆元素);
          }
        } else {
          const label = 槽位.querySelector('.耐久标签');
          if (label) label.textContent = `耐久:${roundDurability(装备物品.自定义数据.get('耐久'))}`;
        }
        let 遮罩 = 槽位.querySelector(`.冷却遮罩`);
        if (!遮罩) {
          遮罩 = ports.document.createElement('div');
        }
        遮罩.className = '冷却遮罩';
        const 进度 = 1 - 装备物品.自定义数据.get('冷却剩余') / 装备物品.最终冷却回合;
        遮罩.style.clipPath = `inset(${进度 * 100}% 0 0 0)`;
        if (!槽位.querySelector(`.冷却遮罩`)) {
          槽位.appendChild(遮罩);
        }
        if (进度 === 1) {
          Reflect.apply(ports.effects.getSetTimeout(ports.actor), undefined, [() => 遮罩.remove(), 220]);
        }
        continue;
      }
      if (
        装备物品 instanceof ports.types.防御装备类 ||
        (装备物品 instanceof ports.types.武器类 && !槽位.querySelector(`.冷却遮罩`))
      ) {
        if (!(装备物品 instanceof ports.types.追踪风弹)) {
          const 耐久标签 = ports.document.createElement('div');
          耐久标签.className = '耐久标签';
          耐久标签.textContent = `耐久:${roundDurability(装备物品.自定义数据.get('耐久'))}`;
          克隆元素.appendChild(耐久标签);
        }
      }
      if (装备物品 instanceof ports.types.卷轴类 && ports.actor.activeScrolls.has(装备物品)) {
        克隆元素.classList.add('卷轴闪烁');
      }
      if (装备物品 instanceof ports.types.宠物) {
        const 血量标签 = ports.document.createElement('div');
        血量标签.className = '宠物血量标签';
        血量标签.textContent = `HP: ${装备物品.自定义数据.get(
          '当前生命值',
        )} / ${装备物品.自定义数据.get('最大生命值')}`;
        克隆元素.appendChild(血量标签);
      }
      槽位.innerHTML = '';
      槽位.appendChild(克隆元素);
    } else {
      槽位.innerHTML = '';
    }
  }
}

/** Native pages render from the submitted input; offline/v1 retain the original clamp. */
export function switchEquipmentPage(ports, direction) {
  if (ports.network.联机模式) {
    if (ports.authoritativeItems) {
      if (ports.itemRequestsReady === false) return;
      const requested =
        ports.requestPage?.(direction) ?? ports.send('playerAction', { type: 'switchPage', dir: direction });
      if (requested !== false)
        animateEquipmentSlide(ports, direction);
      return;
    }
    ports.send('playerAction', { type: 'switchPage', dir: direction });
    // 客户端预表现
  }
  if (!clampEquipmentPage(ports, direction)) return;
  Reflect.apply(ports.effects.getUpdateEquipment(ports.actor), undefined, []);
  animateEquipmentSlide(ports, direction);
}

/** The page slide is a one-off transition; the transform is cleared by a timer. */
export function animateEquipmentSlide(ports, direction) {
  const 装备栏元素 = ports.document?.querySelector('.装备栏');
  if (!装备栏元素) return;
  const slide = {};
  activeSlides.set(装备栏元素, slide);
  装备栏元素.style.transition = 'transform 0.1s ease-out';
  装备栏元素.style.transform = `translateX(${direction > 0 ? '-' : ''}5px)`;
  Reflect.apply(ports.effects.getSetTimeout(ports.actor), undefined, [
    () => {
      if (activeSlides.get(装备栏元素) !== slide) return;
      activeSlides.delete(装备栏元素);
      装备栏元素.style.transform = '';
    },
    100,
  ]);
}
