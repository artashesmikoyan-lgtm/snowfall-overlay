import { createSnowfall } from './index.js';

export function snowfall(node, options = {}) {
  const config = options?.scope === 'element' ? { ...options, target: node } : (options ?? {});
  const instance = createSnowfall(config);
  return {
    update(next = {}) {
      instance.update(next);
    },
    destroy() {
      instance.destroy();
    },
  };
}
