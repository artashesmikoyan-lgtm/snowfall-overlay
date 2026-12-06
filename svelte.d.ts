import type { SnowfallOptions, SnowfallUpdateOptions } from './index.js';

export interface SvelteSnowfallOptions extends SnowfallOptions {
  scope?: 'viewport' | 'element';
}

export interface SvelteActionReturn {
  update(options?: SvelteSnowfallOptions & SnowfallUpdateOptions): void;
  destroy(): void;
}

export function snowfall(node: HTMLElement, options?: SvelteSnowfallOptions): SvelteActionReturn;
