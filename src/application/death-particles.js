import { createDeathParticleElement, populateDeathParticles } from '../ui/player/death-particles.js';

export function runLocalDeathParticles(runtime, container) {
  populateDeathParticles(container, {
    createParticle: (tag) => createDeathParticleElement(runtime.platform.document, tag),
    random: () => runtime.state.game.prng.call(void 0),
  });
}
