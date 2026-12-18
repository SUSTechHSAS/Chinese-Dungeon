export function createEnchantmentPanel(document) {
  const 弹窗 = document.createElement('div');
  弹窗.className = '附魔弹窗';
  弹窗.innerHTML = `
			<div class="附魔头" >
			    <span class="附魔标题">选择要附魔的装备</span>
			    <button class="关闭按钮" click>×</button>
			</div >
			<div class="附魔装备容器"></div>
			<div class="附魔特效"></div>
			        `;
  return 弹窗;
}

export function createEnchantmentOption(document, label) {
  const option = document.createElement('button');
  option.className = '菜单按钮';
  option.textContent = label;
  return option;
}

export function selectEnchantmentCard(容器, 克隆元素, check = () => {}) {
  克隆元素.classList.add('active');
  容器.querySelectorAll('.物品条目').forEach((el) => {
    check();

    if (el !== 克隆元素) {
      el.classList.remove('active');
    }
  });
}
