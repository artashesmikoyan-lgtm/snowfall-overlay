import type { RefObject } from 'react';
import type { Snowfall as SnowfallController, SnowfallOptions } from './index.js';

export function useSnowfall(options?: SnowfallOptions): RefObject<SnowfallController | null>;
export function Snowfall(props: SnowfallOptions): null;
