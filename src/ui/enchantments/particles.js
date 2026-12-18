import { callEnchantmentEffect } from '../../features/enchantments/workflow-scope.js';
import { scheduleEnchantment } from '../../features/enchantments/workflow-actions.js';
export function animateEnchantment(scope, 装备, 弹窗, 装备元素) {
  scope.check();

  const 装备位置 = 装备元素.getBoundingClientRect();
  const 中心X = 装备位置.left + 装备位置.width / 2;
  const 中心Y = 装备位置.top + 装备位置.height / 2;

  const 特效容器 = scope.ports.view.document.createElement('div');
  特效容器.style = `
			        position: fixed;
			        left: ${中心X}px;
			        top: ${中心Y}px;
			        pointer-events: none;
			        z-index: 10001;
			        `;

  scope.ports.view.document.body.appendChild(特效容器);

  const 粒子数 = 12;

  const 基础色相 = 260;

  for (let i = 0; i < 粒子数; i++) {
    const 粒子 = scope.ports.view.document.createElement('div');
    粒子.className = '魔幻粒子';

    const 角度 = callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) * Math.PI * 2;
    const 距离 = 120 + callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) * 80;
    const 目标X = Math.cos(角度) * 距离;
    const 目标Y = Math.sin(角度) * 距离;
    const 大小 = 12 + callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) * 16;
    const 旋转 = callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) * 720;
    const 色相偏移 =
      (callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) - 0.5) * 40;
    const 亮度曲线 = 60 + callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) * 30;

    粒子.style = `
			        --target-x: ${目标X}px;
			        --target-y: ${目标Y}px;
			        --size: ${大小}px;
			        --hue: ${基础色相 + 色相偏移};
			        transform: translateZ(0);
			        --lightness: ${亮度曲线}%;
			        --rotate: ${旋转}deg;
			        --delay: ${callEnchantmentEffect(scope, scope.ports.effects.getRandom(scope.actor), []) * 0.4}s;
			        `;

    特效容器.appendChild(粒子);
  }

  scheduleEnchantment(scope, () => 特效容器.remove(), 2000);
}
