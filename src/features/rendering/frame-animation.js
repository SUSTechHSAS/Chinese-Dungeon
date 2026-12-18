import { PLAYER_MOVEMENT_MS, sampleMovementAnimation } from './movement-animation.js';

export function advanceCamera(ports) {
  const dx = ports.render.相机目标X - ports.render.当前相机X;
  const dy = ports.render.相机目标Y - ports.render.当前相机Y;

  ports.render.当前相机X += dx * ports.data.相机移动速度;
  ports.render.当前相机Y += dy * ports.data.相机移动速度;
  return { dx, dy };
}

export function cameraHasSettled(movement) {
  return Math.abs(movement.dx) < 0.01 && Math.abs(movement.dy) < 0.01;
}

export function snapCameraToTarget(ports) {
  ports.render.当前相机X = ports.render.相机目标X;
  ports.render.当前相机Y = ports.render.相机目标Y;
}

export function advanceEntityAnimation(animationState, currentTime, getDuration) {
  if (!animationState?.正在动画) return false;
  const sample = sampleMovementAnimation(animationState, currentTime, getDuration());
  if (sample) {
    animationState.视觉X = sample.x;
    animationState.视觉Y = sample.y;
  }
  if (!sample || sample.complete) animationState.正在动画 = false;
  return true;
}

export function advancePlayerAnimation(actor, currentTime) {
  return advanceEntityAnimation(
    actor.playerAnimation,
    currentTime,
    () => actor.playerAnimation.持续时间 ?? PLAYER_MOVEMENT_MS,
  );
}

export function updateIntegerViewport(ports) {
  ports.render.视口偏移X = Math.floor(ports.render.当前相机X);
  ports.render.视口偏移Y = Math.floor(ports.render.当前相机Y);
}
