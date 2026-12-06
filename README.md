# Snowfall Overlay

Dependency-free Canvas 2D snowfall, freezing frost, and interactive festive Santas for websites. Snow accumulates on selected HTML elements and the bottom of the overlay, elements can frost over with ice corners, and Santas patrol ledges, plow snow, or drop parachuting gifts. You can also run **Santa-only mode** (`snowflakes: false`) with zero snowflakes.

## Install

```sh
npm install snowfall-overlay
```

To install from a local checkout or tarball before publishing:

```sh
npm pack
npm install ./snowfall-overlay-1.1.0.tgz
```

- **Snowman Builder & Tractor Crash:** With `snowman: true` and `santa.crew.footer` enabled, a green-coat Builder Santa walks along the bottom drift to roll a snowman — right before the snowplow tractor drives through, rams it, and sends its snowballs, carrot-nosed head, scarf, and top hat bouncing and rolling across the floor.

## How to Use

### 1. Mark surfaces that should catch snow or freeze

Add `data-snowfall-surface` where snow should settle, and `data-snowfall-freeze` on cards or buttons that should gradually frost over with icy borders and corner crystals (or pass selectors via `surfaces` and `freeze`):

```html
<header data-snowfall-surface>Site Navigation</header>
<main>
  <article class="card" data-snowfall-surface data-snowfall-freeze>Winter Sale</article>
  <button type="button" data-snowfall-surface>Shop Now</button>
</main>
```

### 2. Start snowfall

Minimal setup (defaults to full viewport with interactive settings button):

```js
import { createSnowfall } from 'snowfall-overlay';

const snow = createSnowfall();
```

Full-featured setup with a weather preset, freezing frost, hanging icicles, gifts, flying sleigh, and snowman:

```js
import { createSnowfall } from 'snowfall-overlay';

const snow = createSnowfall({
  preset: 'flurries',
  icicles: true,
  freeze: true,
  gifts: true,
  snowman: true,
  sleigh: true,
  settings: { position: 'bottom-right', theme: 'auto', label: 'Snow settings' },
  onChange: state => console.log('Updated snowfall:', state),
});
```

Or enable **Santa-only mode** (no falling snowflakes, just animated Santas, sleigh, and gift drops):

```js
const santasOnly = createSnowfall({
  snowflakes: false,
  gifts: true,
  sleigh: true,
  santa: {
    surface: '#site-nav',
    patrols: { buttons: 'main button', cards: 'main .snow-card' },
    crew: { footer: 'footer' },
  },
});
```

### 3. Control snowfall dynamically at runtime

```js
// Switch weather presets or adjust wind & intensity live
snow.setPreset('blizzard');
snow.setWind(-0.6);
snow.setIntensity(0.8);

// Apply multiple changes at once (syncs the settings panel & storage)
snow.update({
  flakeShape: 'crystal',
  parallax: true,
  icicles: true,
  freeze: true,
  color: '#e6f4ff',
});

// Trigger one-off effects
snow.triggerGust(1.1, 3.5); // strength, duration (seconds)
snow.burst(320, 200, 24);   // x, y, particle count
snow.dropGift();            // parachuting gift drop
snow.triggerSleigh();
snow.triggerSanta();

// Inspect state or manage lifecycle
console.log(snow.getState());
snow.clear();
snow.stop();
snow.start();
snow.destroy(); // cleans up canvas, observers, listeners, and settings UI
```

Calling `createSnowfall()` also adds a **Snow settings** button. Visitors can toggle snowfall, snowflakes-only vs Santas-only, choose a weather preset, adjust intensity, opacity, accumulation, wind, gusts, flake style, depth parallax, icicles, element frost, pointer interaction, gifts, or clear snow. Settings are stored in the current browser for this site. Use `settings: false` to hide the panel and disable preference loading, `settings: { position: 'top-right', theme: 'auto', label: 'Winter' }` to customize it, or `storageKey: false` to keep the panel without saving choices. Set `enabled: false` to start off for visitors who have no saved choice.

## Framework Integration

First-class, zero-boilerplate wrappers are included for every major framework:

### Web Component (any framework or vanilla HTML)

```js
import 'snowfall-overlay/web-component';
```

```html
<snowfall-overlay
  preset="flurries"
  icicles
  freeze
  gifts
  sleigh
  snowman
  theme="auto"
></snowfall-overlay>
```

### React / Next.js (`'use client'`)

```jsx
'use client';
import { Snowfall } from 'snowfall-overlay/react';

export function WinterOverlay() {
  return (
    <Snowfall
      preset="flurries"
      icicles
      freeze
      gifts
      snowman
      sleigh
      settings={{ theme: 'auto' }}
    />
  );
}
```

Need imperative control (`snow.current.triggerSleigh()`, `snow.current.dropGift()`)? Use `useSnowfall(options)`:

```jsx
import { useSnowfall } from 'snowfall-overlay/react';

export function WinterOverlay() {
  const snow = useSnowfall({ preset: 'flurries', sleigh: true, gifts: true });
  return <button onClick={() => snow.current?.dropGift()}>Drop gift</button>;
}
```

### Vue 3

```vue
<script setup>
import { useSnowfall } from 'snowfall-overlay/vue';

const snow = useSnowfall({ preset: 'flurries', icicles: true, freeze: true, sleigh: true });
</script>
```

Or with the `vSnowfall` directive: `<div v-snowfall="{ preset: 'flurries', freeze: true }" />`.

### Svelte

```svelte
<script>
  import { snowfall } from 'snowfall-overlay/svelte';
</script>

<div use:snowfall={{ preset: 'flurries', icicles: true, freeze: true, sleigh: true }} />
```

## Plain HTML / CDN

Drop in a single `<script>` tag with `data-snowfall-auto` for zero-JS setup (the created controller is also exposed as `window.SnowfallOverlay.instance`):

```html
<script
  src="https://cdn.jsdelivr.net/npm/snowfall-overlay@1.0.0/browser.js"
  data-snowfall-auto
  data-preset="flurries"
  data-icicles
  data-freeze
  data-gifts
  data-sleigh
  data-snowman
  data-theme="auto"
></script>
```

### `data-snowfall-auto` Attributes

| Attribute | Value / Example | Maps to |
| --- | --- | --- |
| `data-snowfall-auto` | (presence) | Enables automatic `createSnowfall(...)` on load |
| `data-preset` | `gentle` \| `normal` \| `flurries` \| `blizzard` | `preset` |
| `data-snowflakes` | `"false"` | `snowflakes: false` (Santa-only mode) |
| `data-intensity` | `0` to `1` (e.g. `0.7`) | `intensity` |
| `data-wind` | `-1` to `1` (e.g. `-0.4`) | `wind` |
| `data-color` | CSS color (e.g. `#e6f4ff`) | `color` |
| `data-flake-shape` | `circle` \| `crystal` \| `mixed` | `flakeShape` |
| `data-icicles` | flag (`""` or `"false"`) | `icicles` |
| `data-freeze` | flag or CSS selector | `freeze` |
| `data-gifts` | flag (`""` or `"false"`) | `gifts` |
| `data-sleigh` | flag (`""` or `"false"`) | `sleigh` |
| `data-snowman` | flag (`""` or `"false"`) | `snowman` |
| `data-parallax` | flag (`""` or `"false"`) | `parallax` |
| `data-gusts` | flag (`""` or `"false"`) | `gusts` |
| `data-settings` | `"false"` | `settings: false` |
| `data-theme` | `dark` \| `light` \| `auto` | `settings.theme` |
| `data-position` | `bottom-right` \| `bottom-left` \| `top-right` \| `top-left` | `settings.position` |
| `data-label` | Text (e.g. `"Winter"`) | `settings.label` |

Or load `browser.js` and configure it in JavaScript (you can also import `'snowfall-overlay/browser'` or copy `browser.js` from the package):

```html
<nav id="site-nav"><a href="#work">Work</a></nav>
<main id="work">
  <button type="button">View projects</button>
  <article class="snow-card" data-snowfall-freeze><h2>Winter collection</h2></article>
</main>
<footer>Portfolio</footer>
<script src="https://cdn.jsdelivr.net/npm/snowfall-overlay@1.0.0/browser.js"></script>
<script>
  SnowfallOverlay.createSnowfall({
    preset: 'flurries',
    icicles: true,
    freeze: true,
    gifts: true,
    sleigh: true,
    snowman: true,
    santa: {
      surface: '#site-nav',
      patrols: { buttons: 'main button', cards: 'main .snow-card' },
      crew: { footer: 'footer' },
    },
  });
</script>
```

## Built-in Weather Presets

Pass `preset: '<name>'` to `createSnowfall()`, call `snow.setPreset('<name>')`, or read `PRESETS` directly:

| Preset | `intensity` | `accumulation` | `wind` | `gusts` | `flakeShape` | `parallax` |
| --- | --- | --- | --- | --- | --- | --- |
| `gentle` | `0.3` | `0.6` | `0.08` | `false` | `'circle'` | `true` |
| `normal` | `0.55` | `1` | `0` | `false` | `'circle'` | `false` |
| `flurries` | `0.72` | `0.85` | `0.35` | `true` | `'mixed'` | `true` |
| `blizzard` | `1` | `1.6` | `0.85` | `true` | `'mixed'` | `true` |

## Wind, Visual Effects & Freezing

- **Wind & gusts**: `wind` sets steady horizontal wind from `-1` (left) to `1` (right). `gusts: true` adds natural swells and lulls, or call `snow.triggerGust(strength, duration)` on demand. Strong gusts lift powder directly off deep drifts.
- **Flake styles & depth**: Set `flakeShape` to `'circle'`, `'crystal'`, or `'mixed'` (larger flakes render as rotating six-point snow crystals). Enable `parallax: true` for three depth layers with distinct speeds, sizes, and background drift passing behind elevated cards.
- **Hanging icicles**: Set `icicles: true` to grow translucent icicles beneath snow-covered ledges; sweeping or bursting the snow above snaps them off.
- **Element freezing (`freeze`)**: Mark elements with `data-snowfall-freeze` or pass `freeze: true` / a CSS selector (e.g. `freeze: '.snow-card'`). As snow settles on those elements, icy borders, top frost shimmer, and corner ice fronds build up; brushing, bursting, or Santa sweeping chips frost away.
- **Touch, scroll & puffs**: Touch swipes scatter drifts just like a mouse, `scrollBreeze: true` lets page and container scroll momentum gently stir falling snow, and `bursts: true` spawns a snow puff at click/tap coordinates (or call `snow.burst(x, y, count)`).

## Festive crew, gifts & continuous Santa patrols

```js
import { createSnowfall } from 'snowfall-overlay';

const snow = createSnowfall({
  sleigh: true,
  gifts: true,
  snowman: true,
  santa: {
    surface: '#site-nav',
    patrols: {
      buttons: 'main button',
      cards: 'main .snow-card',
    },
    crew: { footer: 'footer' },
    speed: 0.4,
  },
});
```

Use CSS selectors that match your site's markup. `surface` identifies the visible navigation bar. `patrols.buttons` and `patrols.cards` identify the page elements where the other two Santas land and sweep. The package adds these destinations as accumulation surfaces.

- **Animated & interactive Santas**: Santas walk with striding boots, swaying hat pom-poms, blinking eyes, and rosy cheeks. Hovering or clicking near a Santa makes him jump and cheer with golden sparkles (and drops a gift if `gifts: true`).
- **Continuous crew**: The navbar, buttons, and cards each get a dedicated Santa, while `crew` adds the rope Santa and the headlight-beamed, smoke-puffing snowplow tractor at the bottom edge.
- **Santa-only mode**: Set `snowflakes: false` to run Santas, patrols, sleigh, and gift drops cleanly without falling snow.
- **Flying sleigh & gifts**: `sleigh: true` sends Santa and two galloping reindeer across the sky; `gifts: true` drops parachuting gifts that burst into festive sparkles on landing (or call `snow.dropGift(x?, y?)` / `snow.triggerSleigh()`).
- **Snowman**: `snowman: true` builds a scarfed snowman on deep drifts and lets visitors brush or burst it away.
- **Settings controls**: **Snow settings → Mini Santa** toggles the characters and **Santa speed** adjusts speed from 20% to 100%. Call `snow.triggerSanta()` to summon an occasional nav Santa immediately.

## Options

| Option | Default | Purpose |
| --- | --- | --- |
| `target` | Viewport | Constrain drawing to the visible bounds of an element |
| `surfaces` | `'[data-snowfall-surface]'` | CSS selector scoped to the target, or an iterable of elements |
| `preset` | Off | Apply `'gentle'`, `'normal'`, `'flurries'`, or `'blizzard'` as baseline defaults |
| `snowflakes` | `true` | Render falling/accumulating snowflakes (`false` for Santa-only mode) |
| `intensity` | `0.55` | Particle spawn intensity from 0 to 1 |
| `color` | `'#fff'` | CSS color for flakes and accumulation |
| `enabled` | `true` | Start with snowfall enabled |
| `opacity` | `1` | Layer opacity from 0 to 1 |
| `accumulate` | `true` | Collect snow on selected elements |
| `accumulation` | `1` | Rate and maximum depth multiplier from 0 to 2, adjustable independently of snowfall intensity |
| `ground` | `true` | Collect snow at the bottom of the overlay |
| `interactive` | `true` | Deflect flakes, scatter snow, and cheer Santas on pointer move/click |
| `melt` | `true` | Slowly melt accumulated snow |
| `wind` | `0` | Horizontal wind force from `-1` (left) to `1` (right) |
| `gusts` | `false` | Enable automatic wind gusts and lulls |
| `flakeShape` | `'circle'` | Render flakes as `'circle'`, `'crystal'`, or `'mixed'` |
| `parallax` | `false` | Enable 3-layer depth parallax |
| `icicles` | `false` | Grow hanging icicles beneath snow-covered ledges |
| `freeze` | `false` | Freeze elements with frost borders and ice corners (`true`, selector, or `[data-snowfall-freeze]`) |
| `gifts` | `false` | Drop parachuting gifts from sleigh & interactive Santas |
| `scrollBreeze` | `true` | React to page and container scrolling with a gentle breeze |
| `bursts` | `true` | Spawn a snow puff on pointer clicks and taps |
| `sleigh` | `false` | Enable flying sleigh and reindeer flybys (`true` or `{ interval }`) |
| `snowman` | `false` | Automatically build a snowman on deep drifts |
| `zIndex` | `10` | Stacking level of the overlay |
| `settings` | `true` | Show the visitor settings button (`true`, `false`, or `{ position, theme, label }`) |
| `storageKey` | `'snowfall-overlay:preferences'` | Use distinct keys for multiple panels on the same site, or pass `false` to disable saving |
| `onChange` | Off | Callback `(state) => void` invoked when settings or state change |
| `santa` | Off | Configure [continuous patrols](#festive-crew-gifts--continuous-santa-patrols) or occasional Santa visits |

## Instance Methods

The effect starts automatically and returns a controller with:

- `start()`, `stop()`, `clear()`, `refresh()`, `destroy()`
- `setIntensity(value)`, `setEnabled(value)`, `setWind(value)`, `setPreset(name)`
- `update(patch)` — apply partial option/preference updates live (syncs the settings panel and storage)
- `getState()` — read a snapshot of current settings, runtime flags, and active `particleCount`
- `burst(x?, y?, count?)` — spawn a snow puff and scatter nearby snow
- `dropGift(x?, y?)` — drop a parachuting gift box immediately
- `triggerGust(strength?, duration?)` — trigger a temporary wind gust
- `triggerSanta()`, `triggerSleigh()` — summon Santa or the flying sleigh immediately

## Usage Notes & Troubleshooting

- **Saved visitor preferences**: When `settings` is enabled and `storageKey` is set, visitor changes saved in `localStorage` override initial option defaults on reload. Pass `storageKey: false` if your site should always boot with your configured options, or pass distinct `storageKey` values when mounting multiple overlays.
- **Layering & pointer events**: The overlay canvas uses `pointer-events: none` and `zIndex: 10` so clicks, links, and forms always pass through. Raise `zIndex` if sticky headers or modals sit above `10` and you want snow in front of them.
- **Dynamic layouts & CSS animations**: Resize, scroll, and DOM mutations are observed automatically. Call `snow.refresh()` after layout shifts driven purely by CSS keyframe animations or canvas transforms.
- **SSR & SPA lifecycles**: Importing `snowfall-overlay`, `snowfall-overlay/react`, `snowfall-overlay/vue`, `snowfall-overlay/svelte`, or `snowfall-overlay/web-component` on the server is safe, while `createSnowfall()` itself runs only in the browser after `document.body` is mounted.
- **Accessibility & battery**: The overlay automatically hides when `prefers-reduced-motion: reduce` is active and pauses its animation loop when the browser tab is hidden.

Run `npm run build` and open `demo/index.html` for a standalone preview.
