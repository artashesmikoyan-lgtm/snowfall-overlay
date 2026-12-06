import { useEffect, useRef } from 'react';
import { createSnowfall } from './index.js';

export function useSnowfall(options = {}) {
  const instanceRef = useRef(null);
  const latestRef = useRef(options);
  const justMountedRef = useRef(false);
  latestRef.current = options;

  const settingsKey = typeof options.settings === 'object' && options.settings !== null
    ? `${options.settings.position ?? ''}|${options.settings.theme ?? ''}|${options.settings.label ?? ''}`
    : String(options.settings ?? true);

  const surfacesKey = typeof options.surfaces === 'string' ? options.surfaces : 'iterable';

  useEffect(() => {
    const instance = createSnowfall(latestRef.current);
    instanceRef.current = instance;
    justMountedRef.current = true;
    return () => {
      instance.destroy();
      instanceRef.current = null;
    };
  }, [
    options.target,
    surfacesKey,
    options.storageKey,
    settingsKey,
    options.santa?.surface,
    options.santa?.destinations,
    options.santa?.stops,
    options.santa?.patrols?.buttons,
    options.santa?.patrols?.cards,
    options.santa?.crew?.footer,
    options.santa?.interval,
    options.scrollBreeze,
    options.bursts,
  ]);

  useEffect(() => {
    if (!instanceRef.current) return;
    if (justMountedRef.current) {
      justMountedRef.current = false;
      return;
    }
    const patch = {};
    for (const key of [
      'enabled', 'snowflakes', 'intensity', 'opacity', 'accumulation',
      'accumulate', 'ground', 'interactive', 'melt', 'wind', 'gusts',
      'flakeShape', 'parallax', 'icicles', 'freeze', 'gifts', 'sleigh',
      'snowman', 'preset', 'color', 'zIndex',
    ]) {
      if (options[key] !== undefined) patch[key] = options[key];
    }
    if (options.santa?.speed !== undefined) patch.santaSpeed = options.santa.speed;
    if (options.santa?.sleigh !== undefined) patch.sleigh = Boolean(options.santa.sleigh);
    if (options.santa?.snowman !== undefined) patch.snowman = Boolean(options.santa.snowman);
    if (options.santa?.gifts !== undefined) patch.gifts = Boolean(options.santa.gifts);
    instanceRef.current.update(patch);
  }, [
    options.enabled,
    options.snowflakes,
    options.intensity,
    options.opacity,
    options.accumulation,
    options.accumulate,
    options.ground,
    options.interactive,
    options.melt,
    options.wind,
    options.gusts,
    options.flakeShape,
    options.parallax,
    options.icicles,
    options.freeze,
    options.gifts,
    options.sleigh,
    options.snowman,
    options.preset,
    options.color,
    options.zIndex,
    options.santa?.speed,
    options.santa?.sleigh,
    options.santa?.snowman,
    options.santa?.gifts,
  ]);

  return instanceRef;
}

export function Snowfall(props = {}) {
  useSnowfall(props);
  return null;
}
