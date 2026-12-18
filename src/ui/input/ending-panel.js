export function getEndingPanelElements(capabilities) {
  const 遮罩 = capabilities.getDocument().getElementById('结算界面遮罩');
  const 标题元素 = 遮罩.querySelector('.结算标题');
  const 评级元素 = capabilities.getDocument().getElementById('结局评级');
  const 评语元素 = capabilities.getDocument().getElementById('结束评语');
  const 统计容器 = 遮罩.querySelector('.结算统计容器');
  const 凭证码元素 = capabilities.getDocument().getElementById('通关凭证码');
  const 返回按钮 = capabilities.getDocument().getElementById('结算返回主菜单按钮');
  const 导出存档按钮 = capabilities.getDocument().getElementById('结算导出存档按钮');
  const 粒子容器 = capabilities.getDocument().getElementById('结算粒子容器');
  return { 遮罩, 标题元素, 评级元素, 评语元素, 统计容器, 凭证码元素, 返回按钮, 导出存档按钮, 粒子容器 };
}

export function renderEndingStatistics(统计容器, 统计数据, capabilities) {
  统计容器.innerHTML = '';
  for (const [标签, 数据] of Object.entries(统计数据)) {
    const 条目 = capabilities.getDocument().createElement('div');
    条目.className = '统计条目';
    条目.innerHTML = `
			            <div class="统计图标">${数据.图标}</div>
			            <div class="统计数值">${数据.数值}</div>
			            <div class="统计标签">${标签}</div>
			        `;
    统计容器.appendChild(条目);
  }
}

export function renderHardcoreEnding(nodes, 死亡原因, getFloor) {
  nodes.标题元素.textContent = '冒险结束';
  nodes.评级元素.style.display = 'none';
  let 死亡原因文本 = '未知';
  if (死亡原因) {
    if (typeof 死亡原因 === 'string') {
      死亡原因文本 = 死亡原因;
    } else if (死亡原因.类型) {
      死亡原因文本 = `被 ${死亡原因.类型} 击败`;
    }
  }
  nodes.评语元素.textContent = `你在第 ${getFloor()} 层倒下了。\n死亡原因: ${死亡原因文本}`;
  nodes.凭证码元素.parentElement.style.display = 'none';
}

export function renderRatedEnding(nodes, 评级数据, getVoucher) {
  nodes.标题元素.textContent = 评级数据.标题;
  nodes.评级元素.textContent = 评级数据.评级;
  nodes.评级元素.className = `结局评级 ${评级数据.颜色类}`;
  nodes.评语元素.textContent = 评级数据.结束语;
  nodes.评级元素.style.display = 'inline-block';
  nodes.凭证码元素.parentElement.style.display = 'block';
  nodes.凭证码元素.textContent = getVoucher();
}

export function bindEndingPanelActions(nodes, capabilities) {
  nodes.返回按钮.onclick = () => {
    nodes.遮罩.classList.remove('显示');
    capabilities.scheduleHide(() => {
      nodes.遮罩.style.display = 'none';
    }, 500);
    capabilities.resetGameState();
    capabilities.showMainMenu();
  };

  nodes.导出存档按钮.onclick = () => {
    capabilities.exportSave();
  };
}

export function revealEndingPanel(nodes, capabilities, defeat = false) {
  if (defeat) nodes.遮罩.classList.add('死亡入场');
  else nodes.遮罩.classList.remove('死亡入场');
  capabilities.generateParticles(nodes.粒子容器);
  nodes.遮罩.style.display = 'flex';
  capabilities.requestAnimationFrame(() => {
    nodes.遮罩.classList.add('显示');
  });
}
