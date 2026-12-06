export type WeatherPreset = 'gentle' | 'normal' | 'flurries' | 'blizzard';
export type FlakeShape = 'circle' | 'crystal' | 'mixed';
export type SettingsPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type SettingsTheme = 'dark' | 'light' | 'auto';

export interface SnowfallPresetConfig {
  readonly intensity: number;
  readonly accumulation: number;
  readonly wind: number;
  readonly gusts: boolean;
  readonly flakeShape: FlakeShape;
  readonly parallax: boolean;
}

export const PRESETS: Readonly<Record<WeatherPreset, SnowfallPresetConfig>>;

export interface SnowfallSettingsOptions {
  /** Corner position for the settings button and panel. Defaults to 'bottom-right'. */
  position?: SettingsPosition;
  /** Color scheme for the settings UI. Defaults to 'dark'. */
  theme?: SettingsTheme;
  /** Button label text. Defaults to 'Snow settings'. */
  label?: string;
}

export interface SnowfallState {
  running: boolean;
  enabled: boolean;
  snowflakes: boolean;
  intensity: number;
  opacity: number;
  accumulation: number;
  accumulate: boolean;
  ground: boolean;
  interactive: boolean;
  melt: boolean;
  wind: number;
  gusts: boolean;
  flakeShape: FlakeShape;
  parallax: boolean;
  icicles: boolean;
  freeze: boolean | string;
  gifts: boolean;
  sleigh: boolean;
  snowman: boolean;
  santaEnabled: boolean;
  santaSpeed: number;
  preset: WeatherPreset | 'custom';
  color: string;
  zIndex: number;
  particleCount: number;
}

export interface SnowfallUpdateOptions {
  enabled?: boolean;
  snowflakes?: boolean;
  intensity?: number;
  opacity?: number;
  accumulation?: number;
  accumulate?: boolean;
  ground?: boolean;
  interactive?: boolean;
  melt?: boolean;
  wind?: number;
  gusts?: boolean;
  flakeShape?: FlakeShape;
  parallax?: boolean;
  icicles?: boolean;
  freeze?: boolean | string;
  gifts?: boolean;
  sleigh?: boolean;
  snowman?: boolean;
  santaEnabled?: boolean;
  santaSpeed?: number;
  preset?: WeatherPreset | 'custom';
  color?: string;
  zIndex?: number;
}

export interface SnowfallOptions {
  /** Defaults to the viewport. */
  target?: HTMLElement;
  /** Selector scoped to the target, or a collection of explicit surfaces. */
  surfaces?: string | Iterable<Element>;
  /** Apply a built-in weather preset as baseline defaults. */
  preset?: WeatherPreset;
  /** Render falling & accumulating snowflakes. Set false for Santa-only mode. Defaults to true. */
  snowflakes?: boolean;
  /** Number from 0 to 1. Defaults to 0.55. */
  intensity?: number;
  color?: string;
  enabled?: boolean;
  /** Number from 0 to 1. Defaults to 1. */
  opacity?: number;
  accumulate?: boolean;
  /** Accumulation rate and depth multiplier from 0 to 2. Defaults to 1. */
  accumulation?: number;
  ground?: boolean;
  interactive?: boolean;
  melt?: boolean;
  /** Horizontal wind force from -1 (left) to 1 (right). Defaults to 0. */
  wind?: number;
  /** Enable natural wind gusts. Defaults to false. */
  gusts?: boolean;
  /** Flake rendering style: 'circle', 'crystal', or 'mixed'. Defaults to 'circle'. */
  flakeShape?: FlakeShape;
  /** Enable 3-layer depth parallax for flakes. Defaults to false. */
  parallax?: boolean;
  /** Grow hanging icicles beneath snow-covered ledges. Defaults to false. */
  icicles?: boolean;
  /** Freeze surfaces with frost borders and ice corners (true, CSS selector, or [data-snowfall-freeze]). Defaults to false. */
  freeze?: boolean | string;
  /** Drop parachuting festive gifts from the flying sleigh or interactive Santas. Defaults to false. */
  gifts?: boolean;
  /** React to page and container scrolling with a gentle breeze. Defaults to true. */
  scrollBreeze?: boolean;
  /** Spawn a snow puff on pointer clicks and taps. Defaults to true. */
  bursts?: boolean;
  /** Enable periodic flying sleigh and reindeer flybys. Defaults to false. */
  sleigh?: boolean | { interval?: number };
  /** Build a snowman automatically on deep drifts. Defaults to false. */
  snowman?: boolean;
  zIndex?: number;
  /** Show the settings button or customize its position, theme, and label. Defaults to true. */
  settings?: boolean | SnowfallSettingsOptions;
  /** Override the localStorage key, or pass false to disable persistence. */
  storageKey?: string | false;
  /** Callback invoked when settings or state are updated. */
  onChange?: (state: SnowfallState) => void;
  /** Opt into Santa's occasional cleanup of a navigation surface. */
  santa?: {
    surface: string;
    /** Selector for jump destinations inside the surface. */
    stops?: string;
    /** Selector for visible jump destinations outside the navigation surface. */
    destinations?: string;
    /** Give the nav, buttons and cards independent continuous cleaners. Crew routes also repeat. */
    patrols?: { buttons: string; cards: string };
    /** Minimum time between cleanups in seconds. Defaults to 35. */
    interval?: number;
    /** Animation playback speed from 0.2 to 1. Defaults to 0.4. */
    speed?: number;
    /** Enable the rope cleaner and bottom plow. The footer marks the end of the rope and jumper routes. */
    crew?: { footer: string };
    /** Also enable the flying sleigh flyby from the Santa config. */
    sleigh?: boolean | { interval?: number };
    /** Also enable the snowman builder from the Santa config. */
    snowman?: boolean;
    /** Also enable parachuting gift drops from the Santa config. */
    gifts?: boolean;
  };
}

export interface Snowfall {
  start(): void;
  stop(): void;
  clear(): void;
  refresh(): void;
  setIntensity(value: number): void;
  setEnabled(value: boolean): void;
  setWind(value: number): void;
  setPreset(preset: WeatherPreset): void;
  update(options: SnowfallUpdateOptions): void;
  getState(): SnowfallState;
  burst(x?: number, y?: number, count?: number): void;
  dropGift(x?: number, y?: number): void;
  triggerGust(strength?: number, duration?: number): void;
  triggerSanta(): void;
  triggerSleigh(): void;
  destroy(): void;
}

export function createSnowfall(options?: SnowfallOptions): Snowfall;
