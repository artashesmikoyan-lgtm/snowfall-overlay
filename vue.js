import { onMounted, onUnmounted, shallowRef, unref, watch } from 'vue';
import { createSnowfall } from './index.js';

export function useSnowfall(options = {}) {
  const instance = shallowRef(null);
  const resolve = () => (typeof options === 'function' ? options() : unref(options) ?? {});

  onMounted(() => {
    instance.value = createSnowfall(resolve());
  });

  watch(resolve, next => {
    instance.value?.update(next);
  }, { deep: true });

  onUnmounted(() => {
    instance.value?.destroy();
    instance.value = null;
  });

  return instance;
}

const directiveMap = new WeakMap();

export const vSnowfall = {
  mounted(el, binding) {
    const opts = binding?.value ?? {};
    const config = opts.scope === 'element' ? { ...opts, target: el } : opts;
    directiveMap.set(el, createSnowfall(config));
  },
  updated(el, binding) {
    directiveMap.get(el)?.update(binding?.value ?? {});
  },
  unmounted(el) {
    directiveMap.get(el)?.destroy();
    directiveMap.delete(el);
  },
};
