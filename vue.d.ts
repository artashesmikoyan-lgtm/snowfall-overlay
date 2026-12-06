import type { Directive, MaybeRefOrGetter, ShallowRef } from 'vue';
import type { Snowfall, SnowfallOptions } from './index.js';

export type VueSnowfallOptions = SnowfallOptions & { scope?: 'viewport' | 'element' };

export function useSnowfall(options?: MaybeRefOrGetter<SnowfallOptions>): ShallowRef<Snowfall | null>;
export const vSnowfall: Directive<HTMLElement, VueSnowfallOptions | undefined>;
