export function drawDungeonDeathMarkers(ports) {
  if (ports.deathMarkers.length > 0) {
    const now = ports.clock.now();
    const BEAM_DURATION = 500; // 光束动画持续时间

    ports.deathMarkers.forEach((标记) => {
      if (ports.effects?.getIsCellVisible &&
          !Reflect.apply(ports.effects.getIsCellVisible(ports.actor), undefined, [标记.x, 标记.y])) return;
      const elapsedTime = now - 标记.startTime;
      if (elapsedTime < 0) return; // 还未到此标记的动画时间

      const 屏幕X = (标记.x - ports.camera.x + 0.5) * ports.cellSize;
      const 屏幕Y = (标记.y - ports.camera.y + 0.5) * ports.cellSize;

      ports.ctx.save();

      if (elapsedTime < BEAM_DURATION) {
        // 阶段1: 光束降落动画
        const progress = elapsedTime / BEAM_DURATION;
        const beamHeight = 屏幕Y + ports.cellSize / 2;
        const currentY = beamHeight * progress;
        const gradient = ports.ctx.createLinearGradient(屏幕X, 0, 屏幕X, currentY);

        gradient.addColorStop(0, 'rgba(255, 68, 68, 0)');
        gradient.addColorStop(0.8, 'rgba(255, 68, 68, 0.8)');
        gradient.addColorStop(1, 'rgba(255, 255, 255, 1)');

        ports.ctx.fillStyle = gradient;
        ports.ctx.fillRect(屏幕X - 2, 0, 4, currentY);

        // 落地时的冲击波效果
        if (progress > 0.8) {
          const rippleProgress = (progress - 0.8) / 0.2;
          ports.ctx.strokeStyle = `rgba(255, 100, 100, ${1 - rippleProgress})`;
          ports.ctx.lineWidth = 2;
          ports.ctx.beginPath();
          ports.ctx.arc(屏幕X, 屏幕Y, ports.cellSize * 0.8 * rippleProgress, 0, Math.PI * 2);
          ports.ctx.stroke();
        }
      } else {
        // 阶段2: 死亡标记脉冲显示
        const pulseTime = elapsedTime - BEAM_DURATION;
        const alpha = 0.6 + Math.sin(pulseTime / 300) * 0.2;
        ports.ctx.globalAlpha = alpha;
        ports.ctx.fillStyle = '#ff4444';
        ports.ctx.font = `${ports.cellSize * 0.8}px color-emoji`;
        ports.ctx.textAlign = 'center';
        ports.ctx.textBaseline = 'middle';
        ports.ctx.shadowColor = '#ff0000';
        ports.ctx.shadowBlur = 15;
        ports.ctx.fillText(ports.icons.死亡图标, 屏幕X, 屏幕Y);
      }

      ports.ctx.restore();
    });
  }
}
