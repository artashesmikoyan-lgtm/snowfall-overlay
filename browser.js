(() => {
'use strict';
const COLUMN = 4;
const MAX_PARTICLES = 500;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const PRESETS = Object.freeze({
  gentle: Object.freeze({
    intensity: 0.3, accumulation: 0.6, wind: 0.08, gusts: false, flakeShape: 'circle', parallax: true,
  }),
  normal: Object.freeze({
    intensity: 0.55, accumulation: 1, wind: 0, gusts: false, flakeShape: 'circle', parallax: false,
  }),
  flurries: Object.freeze({
    intensity: 0.72, accumulation: 0.85, wind: 0.35, gusts: true, flakeShape: 'mixed', parallax: true,
  }),
  blizzard: Object.freeze({
    intensity: 1, accumulation: 1.6, wind: 0.85, gusts: true, flakeShape: 'mixed', parallax: true,
  }),
});

const VALID_SHAPES = new Set(['circle', 'crystal', 'mixed']);
const VALID_POSITIONS = new Set(['bottom-right', 'bottom-left', 'top-right', 'top-left']);
const VALID_THEMES = new Set(['dark', 'light', 'auto']);
const LAYER_ALPHAS = [0.42, 0.78, 0.94];
const GIFT_COLORS = ['#e74c3c', '#2ecc71', '#3b82f6', '#9b59b6'];
const GIFT_RIBBONS = ['#f7c948', '#ffffff'];

function createSnowfall(options = {}) {
  const { preset } = options;
  if (preset !== undefined && (typeof preset !== 'string' || !Object.hasOwn(PRESETS, preset))) {
    throw new RangeError(`Unknown snowfall preset "${preset}". Expected one of: ${Object.keys(PRESETS).join(', ')}.`);
  }
  const presetValues = preset ? PRESETS[preset] : undefined;

  const {
    target,
    surfaces = '[data-snowfall-surface]',
    intensity = presetValues?.intensity ?? 0.55,
    color = '#fff',
    ground = true,
    interactive = true,
    melt = true,
    zIndex = 10,
    enabled = true,
    opacity = 1,
    accumulate = true,
    settings = true,
    accumulation = presetValues?.accumulation ?? 1,
    wind: initialWind = presetValues?.wind ?? 0,
    gusts: initialGusts = presetValues?.gusts ?? false,
    flakeShape: initialShape = presetValues?.flakeShape ?? 'circle',
    parallax: initialParallax = presetValues?.parallax ?? false,
    icicles: initialIcicles = false,
    freeze: initialFreeze = false,
    snowflakes: initialSnowflakes = true,
    gifts: initialGifts = false,
    scrollBreeze = true,
    bursts = true,
    sleigh: sleighOption = false,
    snowman: snowmanOption = false,
    santa,
    storageKey = 'snowfall-overlay:preferences',
    onChange,
  } = options;

  if (!VALID_SHAPES.has(initialShape)) {
    throw new RangeError(`Invalid flakeShape "${initialShape}". Expected "circle", "crystal", or "mixed".`);
  }

  const doc = target?.ownerDocument ?? globalThis.document;
  const view = doc?.defaultView;
  if (!view || !doc.body) throw new Error('Create snowfall after the document body is available.');

  if (typeof surfaces === 'string') (target ?? doc).querySelectorAll(surfaces);
  const canvas = doc.createElement('canvas');
  canvas.setAttribute('data-snowfall-canvas', '');
  canvas.setAttribute('aria-hidden', 'true');
  let currentZIndex = Number.isFinite(zIndex) ? zIndex : 10;
  Object.assign(canvas.style, {
    position: 'fixed', pointerEvents: 'none', zIndex: String(currentZIndex), margin: '0',
  });
  const context = canvas.getContext('2d');
  if (!context) {
    const noop = () => {};
    return {
      start: noop, stop: noop, clear: noop, refresh: noop, setIntensity: noop,
      setEnabled: noop, setWind: noop, setPreset: noop, update: noop,
      getState: () => ({}), burst: noop, dropGift: noop, triggerGust: noop,
      triggerSanta: noop, triggerSleigh: noop, destroy: noop,
    };
  }

  const explicitSurfaces = typeof surfaces === 'string' ? null : Array.from(surfaces);
  const motion = view.matchMedia('(prefers-reduced-motion: reduce)');
  const listeners = new view.AbortController();
  const eventOptions = { signal: listeners.signal };
  const particles = [];
  const giftDrops = [];
  const tractorSmoke = [];
  const santaSparkles = [];
  const beds = new Map();
  const floor = {};
  let frame = 0;
  let previous = 0;
  let animTime = 0;
  let spawnCredit = 0;
  let dirty = true;
  let running = false;
  let destroyed = false;
  let width = 0;
  let height = 0;
  let left = 0;
  let top = 0;
  let pointer;
  let sweep;
  let observed = new Set();
  let activeBeds = [];
  let density;
  let panel;
  let flakeColor = String(color);
  let activeEnabled = Boolean(enabled);
  let activeOpacity = Number.isFinite(opacity) ? clamp(opacity, 0, 1) : 1;
  let activeAccumulate = Boolean(accumulate);
  let activeGround = Boolean(ground);
  let activeInteractive = Boolean(interactive);
  let activeMelt = Boolean(melt);
  let activeAccumulation = Number.isFinite(accumulation) ? clamp(accumulation, 0, 2) : 1;
  let activeWind = Number.isFinite(initialWind) ? clamp(initialWind, -1, 1) : 0;
  let activeGusts = Boolean(initialGusts);
  let activeShape = initialShape;
  let activeParallax = Boolean(initialParallax);
  let activeIcicles = Boolean(initialIcicles);
  let activeFreeze = typeof initialFreeze === 'string' ? initialFreeze : Boolean(initialFreeze);
  let activeSnowflakes = Boolean(initialSnowflakes);
  let activeGifts = Boolean(initialGifts || santa?.gifts);

  let gustCurrent = 0;
  let gustTarget = 0;
  let gustTimer = 3;
  let manualGust = null;

  let scrollVx = 0;
  let scrollVy = 0;
  const scrollPositions = new WeakMap();
  let lastWinScrollX = view.scrollX || 0;
  let lastWinScrollY = view.scrollY || 0;
  let preferences;

  setIntensity(intensity);

  const sleighConfig = sleighOption || santa?.sleigh || false;
  const sleighInterval = typeof sleighConfig === 'object' && Number.isFinite(sleighConfig?.interval)
    ? Math.max(5, sleighConfig.interval) : 45;
  const settingsEnabled = Boolean(settings);
  const settingsPosition = typeof settings === 'object' && VALID_POSITIONS.has(settings?.position)
    ? settings.position : 'bottom-right';
  const settingsTheme = typeof settings === 'object' && VALID_THEMES.has(settings?.theme)
    ? settings.theme : 'dark';
  const settingsLabel = typeof settings === 'object' && settings?.label
    ? String(settings.label) : 'Snow settings';

  preferences = {
    enabled: activeEnabled,
    snowflakes: activeSnowflakes,
    intensity: density,
    opacity: activeOpacity,
    accumulate: activeAccumulate,
    ground: activeGround,
    interactive: activeInteractive,
    melt: activeMelt,
    accumulation: activeAccumulation,
    santaEnabled: true,
    santaSpeed: Number.isFinite(santa?.speed) ? clamp(santa.speed, 0.2, 1) : 0.4,
    wind: activeWind,
    gusts: activeGusts,
    flakeShape: activeShape,
    parallax: activeParallax,
    icicles: activeIcicles,
    freeze: Boolean(activeFreeze),
    gifts: activeGifts,
    sleigh: Boolean(sleighConfig),
    snowman: Boolean(snowmanOption || santa?.snowman),
    preset: preset ?? 'custom',
  };

  const scene = target ?? doc;
  const santaSurface = santa?.surface;
  const santaStops = santa?.stops ?? 'a, button, [role="button"]';
  const santaDestinations = santa?.destinations;
  const patrols = santa?.patrols;
  const santaFooter = santa?.crew?.footer;
  const santaInterval = Number.isFinite(santa?.interval) ? Math.max(1, santa.interval) : 35;
  if (santaSurface) {
    scene.querySelector(santaSurface);
    scene.querySelector(santaDestinations ?? santaStops);
    if (patrols) {
      scene.querySelector(patrols.buttons);
      scene.querySelector(patrols.cards);
    }
    if (santaFooter) scene.querySelector(santaFooter);
  }
  let santaReadyIn = santaInterval;
  let santaForce = false;
  let santaExcited = 0;
  let santaRun;
  let santaPose;
  const pagePatrols = [{}, {}];
  let patrolTargets = [[], []];
  let patrolPoses = [];
  let navTime = 0;
  let navColumn;
  let santaRoof;
  let ropePose;
  let ropeRun;
  let tractorPose;
  let tractorRun;
  let tractorWait = 4;
  let tractorWaves = true;
  let tractorSmokeCd = 0;
  let footerElement;
  let footerEdge = Infinity;

  let sleighRun;
  let sleighWait = 4;
  let sleighDir = 1;
  let sleighPose;
  let sleighGiftCd = 0;
  let snowmanState;
  let snowmanWait = 2;
  let snowmanPose;
  const snowmanParts = [];
  let builderRun;
  let builderPose;

  let storage;
  if (settingsEnabled && storageKey) try {
    storage = view.localStorage;
    const saved = JSON.parse(storage.getItem(storageKey));
    for (const key of Object.keys(preferences)) {
      const value = saved?.[key];
      if (typeof preferences[key] === 'boolean' && typeof value === 'boolean') preferences[key] = value;
      else if (typeof preferences[key] === 'number' && Number.isFinite(value)) {
        const min = key === 'santaSpeed' ? 0.2 : key === 'wind' ? -1 : 0;
        const max = key === 'accumulation' ? 2 : 1;
        preferences[key] = clamp(value, min, max);
      } else if (key === 'flakeShape' && VALID_SHAPES.has(value)) {
        preferences[key] = value;
      } else if (key === 'preset' && (value === 'custom' || Object.hasOwn(PRESETS, value))) {
        preferences[key] = value;
      }
    }
  } catch {
    storage = undefined;
  }

  function persistPreferences() {
    try {
      storage?.setItem(storageKey, JSON.stringify(preferences));
    } catch {
      // Settings still apply when storage is unavailable.
    }
  }

  function notifyChange() {
    if (typeof onChange === 'function') onChange(getState());
  }

  function refresh() {
    dirty = true;
  }

  const resize = new view.ResizeObserver(refresh);
  resize.observe(target ?? doc.documentElement);
  const mutations = new view.MutationObserver(records => {
    if (records.some(record => !record.target.matches?.('[data-snowfall-canvas]'))) refresh();
  });
  mutations.observe(target ?? doc.documentElement, {
    subtree: true, childList: true, attributes: true,
  });

  function measure() {
    dirty = false;
    const rect = target?.getBoundingClientRect();
    const visible = !target || (target.isConnected && view.getComputedStyle(target).visibility === 'visible');
    left = Math.max(0, rect?.left ?? 0);
    top = Math.max(0, rect?.top ?? 0);
    width = visible ? Math.max(0, Math.min(view.innerWidth, rect?.right ?? Infinity) - left) : 0;
    height = Math.max(0, Math.min(view.innerHeight, rect?.bottom ?? Infinity) - top);
    footerElement = santaFooter ? scene.querySelector(santaFooter) : null;
    const footer = footerElement?.getBoundingClientRect();
    footerEdge = footer && footer.top < top + height - 24 && footer.bottom > top ? footer.top - top : Infinity;
    const scale = Math.min(view.devicePixelRatio || 1, 2, 4096 / Math.max(width, height, 1));
    const pixelWidth = Math.ceil(width * scale);
    const pixelHeight = Math.ceil(height * scale);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    Object.assign(canvas.style, {
      left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px',
    });
    context.setTransform(scale, 0, 0, scale, 0, 0);

    const elements = new Set(explicitSurfaces ?? (target ?? doc).querySelectorAll(surfaces));
    for (const element of (target ?? doc).querySelectorAll('[data-snowfall-freeze]')) {
      elements.add(element);
    }
    if (typeof activeFreeze === 'string') {
      for (const element of (target ?? doc).querySelectorAll(activeFreeze)) {
        elements.add(element);
      }
    }
    const rail = santaSurface ? scene.querySelector(santaSurface) : null;
    if (rail) {
      elements.add(rail);
      const stops = santaDestinations ? scene.querySelectorAll(santaDestinations) : rail.querySelectorAll(santaStops);
      for (const stop of stops) elements.add(stop);
    }
    if (patrols) {
      patrolTargets = [patrols.buttons, patrols.cards].map(selector => [...scene.querySelectorAll(selector)]);
      for (const targets of patrolTargets) {
        for (const element of targets) elements.add(element);
      }
    }
    for (const element of observed) if (!elements.has(element)) resize.unobserve(element);
    for (const element of elements) if (!observed.has(element)) resize.observe(element);
    observed = elements;
    for (const key of beds.keys()) if (key !== floor && !elements.has(key)) beds.delete(key);

    activeBeds = [];
    const needElementBeds = (activeAccumulate && activeAccumulation > 0)
      || (!activeSnowflakes && Boolean(santaSurface))
      || Boolean(activeFreeze);
    for (const element of elements) {
      if (!element.isConnected || (target && !target.contains(element))) continue;
      const markedFreeze = element.hasAttribute('data-snowfall-freeze')
        || (typeof activeFreeze === 'string' && element.matches(activeFreeze));
      if (!needElementBeds && !markedFreeze) continue;
      const box = element.getBoundingClientRect();
      const x = box.left - left;
      const y = box.top - top;
      if (box.width === 0 || box.height === 0 || x >= width || x + box.width <= 0 || y < 0 || y > height) continue;
      if (view.getComputedStyle(element).visibility !== 'visible') continue;
      const canFreeze = activeFreeze === true || markedFreeze;
      placeBed(element, x, y, box.width, 14, box.height, canFreeze);
    }
    if (((activeGround && activeAccumulation > 0) || (!activeSnowflakes && santaFooter)) && width > 0 && height > 0) {
      placeBed(floor, 0, height, width, 28, 0, false);
    }
    santaRoof = beds.get(rail);
    activeBeds.sort((a, b) => a.y - b.y);
  }

  function placeBed(key, x, y, span, limit, bedHeight = 0, canFreeze = false) {
    const count = Math.max(1, Math.min(2048, Math.ceil(span / COLUMN)));
    const bed = beds.get(key) ?? { next: 0, frost: 0 };
    if (bed.depth?.length !== count) {
      const old = bed.depth;
      bed.depth = Float32Array.from({ length: count }, (_, index) =>
        old?.[Math.min(old.length - 1, Math.floor(index * old.length / count))] ?? 0);
    }
    bed.isGround = key === floor;
    bed.height = bedHeight;
    bed.canFreeze = canFreeze;
    if (!bed.isGround) {
      const icicleCount = Math.max(1, Math.floor(span / 18));
      if (bed.icicles?.length !== icicleCount) {
        const oldIcicles = bed.icicles;
        bed.icicles = Float32Array.from({ length: icicleCount }, (_, index) =>
          oldIcicles?.[Math.min(oldIcicles.length - 1, Math.floor(index * oldIcicles.length / icicleCount))] ?? 0);
        bed.icicleMax = Float32Array.from({ length: icicleCount }, (_, index) => {
          const hash = ((index * 2654435761) >>> 0) % 100;
          return 8 + (hash / 100) * 12;
        });
      }
    }
    Object.assign(bed, { x, y, span, limit, step: span / count });
    beds.set(key, bed);
    activeBeds.push(bed);
  }

  function snapIcicles(bed, startCol, endCol) {
    if (!bed.icicles || bed.isGround || !bed.depth.length) return;
    const count = bed.icicles.length;
    const first = Math.max(0, Math.floor(startCol * count / bed.depth.length));
    const last = Math.min(count - 1, Math.floor(endCol * count / bed.depth.length));
    const icicleStep = bed.span / count;
    for (let index = first; index <= last; index++) {
      const length = bed.icicles[index];
      if (length <= 0) continue;
      if (length > 2 && particles.length < MAX_PARTICLES) {
        particles.push({
          x: bed.x + (index + 0.5) * icicleStep,
          y: bed.y + length * 0.5,
          vx: (Math.random() - 0.5) * 30,
          vy: 45 + Math.random() * 60,
          radius: 0.8 + Math.random() * 0.7,
          powder: true,
        });
      }
      bed.icicles[index] = 0;
    }
  }

  function emitSparkles(x, y, count = 8, festive = true) {
    for (let index = 0; index < count && santaSparkles.length < 120; index++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 85;
      santaSparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: 1.5 + Math.random() * 2.2,
        alpha: 1,
        color: festive && index % 2 === 0 ? '#ffe27a' : '#fff',
      });
    }
  }

  function spawnGift(x, y = -12) {
    if (destroyed || !width || !height || giftDrops.length >= 16) return;
    const seed = giftDrops.length + Math.floor(animTime * 10);
    giftDrops.push({
      x: clamp(x ?? (40 + Math.random() * Math.max(20, width - 80)), 20, Math.max(20, width - 20)),
      y,
      vy: 38 + Math.random() * 14,
      sway: Math.random() * Math.PI * 2,
      color: GIFT_COLORS[seed % GIFT_COLORS.length],
      ribbon: GIFT_RIBBONS[seed % GIFT_RIBBONS.length],
    });
  }

  function popSnowman(direction = 0, { rammed = false } = {}) {
    if (!snowmanState) return;
    const { bed, column, progress } = snowmanState;
    const x = bed.x + (column + 0.5) * bed.step;
    const y = bed.y;
    const dir = direction || (Math.random() < 0.5 ? -1 : 1);
    const boost = rammed ? 1.35 : 0.85;
    const addPart = (kind, r, offsetY, vxScale, vyBase) => {
      if (snowmanParts.length >= 30) return;
      const vx = dir * (vxScale + Math.random() * 55) * boost;
      const vy = -(vyBase + Math.random() * 55) * boost;
      const life = 5.5 + Math.random() * 1.5;
      snowmanParts.push({
        kind,
        x,
        y: y + offsetY,
        vx,
        vy,
        r,
        rot: 0,
        omega: kind === 'hat' || kind === 'scarf' ? dir * (6 + Math.random() * 5) : vx / Math.max(4, r),
        floorY: y,
        life,
        maxLife: life,
        color: flakeColor,
      });
    };
    if (progress > 0.08) addPart('base', 10, -9, 115, 85);
    if (progress > 0.32) addPart('mid', 7.5, -23, 150, 145);
    if (progress > 0.66) {
      addPart('head', 5.5, -34, 105, 195);
      addPart('hat', 5, -42, 65, 220);
      addPart('scarf', 4, -30, 80, 160);
    }
    for (let index = 0; index < 20 && particles.length < MAX_PARTICLES; index++) {
      const angle = -Math.PI * Math.random();
      const speed = 35 + Math.random() * 95;
      particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: (y - 14) + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed + dir * 60,
        vy: Math.sin(angle) * speed - 20,
        radius: 0.9 + Math.random() * 1.6,
        powder: true,
      });
    }
    if (builderRun && ['walk_in', 'build', 'admire'].includes(builderRun.phase)) {
      builderRun.phase = 'shock';
      builderRun.timer = 0;
      builderRun.facing = dir < 0 ? -1 : 1;
      builderRun.x = clamp(builderRun.x - 10, 14, width - 14);
    }
    snowmanState = undefined;
    snowmanPose = undefined;
    snowmanWait = rammed ? 9 : 6;
  }

  function burstAt(cx, cy, count = 16) {
    if (destroyed || !width || !height) return;
    const total = clamp(Math.round(count), 1, 60);
    for (let index = 0; index < total && particles.length < MAX_PARTICLES; index++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 130;
      particles.push({
        x: cx + (Math.random() - 0.5) * 8,
        y: cy + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        radius: 0.8 + Math.random() * 1.7,
        powder: true,
      });
    }
    for (const bed of activeBeds) {
      const first = Math.max(0, Math.floor((cx - 28 - bed.x) / bed.step));
      const last = Math.min(bed.depth.length - 1, Math.floor((cx + 28 - bed.x) / bed.step));
      let disturbed = false;
      for (let column = first; column <= last; column++) {
        const depth = bed.depth[column];
        if (depth < 0.6 || Math.abs(bed.y - depth - cy) > 28) continue;
        bed.depth[column] = Math.max(0, depth - 3);
        disturbed = true;
      }
      if (disturbed) {
        snapIcicles(bed, first, last);
        bed.frost = Math.max(0, bed.frost - 0.35);
      }
    }
    if (snowmanPose && Math.hypot(cx - snowmanPose.x, cy - (snowmanPose.y - 16)) < 32) {
      popSnowman(0);
    }
  }

  function hitSantaAt(cx, cy, radius = 28) {
    const poses = [];
    if (santaPose) poses.push(santaPose);
    for (const pose of patrolPoses) poses.push(pose);
    if (tractorPose) poses.push({ x: tractorPose.x + 8, y: tractorPose.y - 12 });
    if (builderPose) poses.push(builderPose);
    return poses.find(pose => Math.hypot(cx - pose.x, cy - (pose.y - 14)) <= radius);
  }

  function movePointer(event) {
    if (!running) return;
    const next = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    if (pointer && next.time - pointer.time < 100) sweep = { from: sweep?.from ?? pointer, to: next };
    pointer = next;
    if (santaExcited <= 0 && hitSantaAt(next.x - left, next.y - top, 26)) {
      santaExcited = 0.7;
    }
  }

  function forgetPointer() {
    pointer = undefined;
    sweep = undefined;
  }

  function brush() {
    if (!sweep) return;
    const { from, to } = sweep;
    sweep = undefined;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 2 || distance > 320) return;
    const segments = Math.ceil(distance / 10);
    for (let index = 0; index <= segments; index++) {
      const x = from.x + dx * index / segments - left;
      const y = from.y + dy * index / segments - top;
      if (snowmanPose && Math.hypot(x - snowmanPose.x, y - (snowmanPose.y - 16)) < 24) {
        popSnowman(Math.sign(dx));
      }
      for (const bed of activeBeds) {
        const first = Math.max(0, Math.floor((x - 13 - bed.x) / bed.step));
        const last = Math.min(bed.depth.length - 1, Math.floor((x + 13 - bed.x) / bed.step));
        let disturbed = false;
        for (let column = first; column <= last; column++) {
          const depth = bed.depth[column];
          if (depth < 0.6 || Math.abs(bed.y - depth - y) > 15) continue;
          bed.depth[column] = Math.max(0, depth - 2);
          disturbed = true;
          if (particles.length < MAX_PARTICLES) particles.push({
            x: bed.x + (column + 0.5) * bed.step, y: bed.y - depth - 2,
            vx: clamp(dx * 8, -180, 180) + (Math.random() - 0.5) * 65,
            vy: -40 - Math.random() * 95, radius: 0.75 + Math.random(), powder: true,
          });
        }
        if (disturbed) {
          snapIcicles(bed, first, last);
          bed.frost = Math.max(0, bed.frost - 0.3);
        }
      }
    }
  }

  function advance(dt, now) {
    animTime += dt;
    if (santaExcited > 0) santaExcited = Math.max(0, santaExcited - dt);
    brush();

    let manualForce = 0;
    if (manualGust) {
      manualGust.remaining -= dt;
      if (manualGust.remaining <= 0) {
        manualGust = null;
      } else {
        const progress = 1 - manualGust.remaining / manualGust.duration;
        manualForce = manualGust.strength * Math.sin(progress * Math.PI);
      }
    }
    if (activeGusts) {
      gustTimer -= dt;
      if (gustTimer <= 0) {
        gustTimer = 3 + Math.random() * 5;
        const bias = activeWind === 0 ? (Math.random() - 0.5) * 1.1 : Math.sign(activeWind) * (0.2 + Math.random() * 0.45);
        gustTarget = Math.random() < 0.35 ? 0 : clamp(bias, -0.65, 0.65);
      }
      gustCurrent += (gustTarget - gustCurrent) * Math.min(1, dt * 1.4);
    } else {
      gustCurrent += (0 - gustCurrent) * Math.min(1, dt * 3);
    }
    const effectiveWind = clamp(activeWind + gustCurrent + manualForce, -1.5, 1.5);

    const scrollDecay = Math.exp(-8 * dt);
    scrollVx *= scrollDecay;
    scrollVy *= scrollDecay;
    if (Math.abs(scrollVx) < 0.5) scrollVx = 0;
    if (Math.abs(scrollVy) < 0.5) scrollVy = 0;

    const pointerX = pointer ? pointer.x - left : Infinity;
    const pointerY = pointer ? pointer.y - top : Infinity;
    if (activeSnowflakes) {
      spawnCredit = Math.min(12, spawnCredit + dt * density * Math.min(180, 25 + width * height / 9000));
      while (spawnCredit >= 1 && particles.length < MAX_PARTICLES) {
        spawnCredit--;
        const depth = activeParallax
          ? (Math.random() < 0.35 ? 0.55 : Math.random() < 0.62 ? 0.95 : 1.4)
          : 1;
        const upwindSpawn = Math.abs(effectiveWind) > 0.25 && Math.random() < Math.min(0.45, Math.abs(effectiveWind) * 0.35);
        const spawnX = upwindSpawn ? (effectiveWind > 0 ? -4 : width + 4) : Math.random() * width;
        const spawnY = upwindSpawn ? Math.random() * height * 0.85 : -5;
        const radius = (0.7 + Math.random() * 1.8) * (activeParallax ? 0.55 + depth * 0.45 : 1);
        const vy = (28 + Math.random() * 58) * (activeParallax ? 0.5 + depth * 0.5 : 1);
        const crystal = activeShape === 'crystal' || (activeShape === 'mixed' && radius >= 1.55);
        const layer = activeParallax ? (depth < 0.7 ? 0 : depth < 1.15 ? 1 : 2) : 1;
        const particle = {
          x: spawnX, y: spawnY, vx: 5 + Math.random() * 12, vy, radius, depth, layer,
        };
        if (crystal) {
          particle.crystal = true;
          particle.angle = Math.random() * Math.PI;
          particle.spin = (Math.random() - 0.5) * 1.8;
        }
        if (activeParallax && layer === 0 && Math.random() < 0.7) {
          particle.background = true;
        }
        particles.push(particle);
      }

      if (Math.abs(effectiveWind) > 0.75 && activeBeds.length && particles.length < MAX_PARTICLES && Math.random() < dt * 18) {
        const bed = activeBeds[Math.floor(Math.random() * activeBeds.length)];
        const column = Math.floor(Math.random() * bed.depth.length);
        if (bed.depth[column] > 4) {
          bed.depth[column] -= 0.6;
          particles.push({
            x: bed.x + (column + 0.5) * bed.step,
            y: bed.y - bed.depth[column] - 2,
            vx: Math.sign(effectiveWind) * (50 + Math.random() * 90),
            vy: -18 - Math.random() * 35,
            radius: 0.75 + Math.random() * 0.9,
            powder: true,
            sourceBed: bed,
          });
        }
      }
    } else {
      spawnCredit = 0;
    }

    for (let index = particles.length - 1; index >= 0; index--) {
      const particle = particles[index];
      const oldY = particle.y;
      if (particle.powder) particle.vy += 260 * dt;
      if (particle.crystal) particle.angle += (particle.spin || 0) * dt;
      const depthFactor = particle.depth ?? 1;
      const dx = particle.x - pointerX;
      const dy = particle.y - pointerY;
      const distance = pointer ? Math.hypot(dx, dy) : Infinity;
      const deflection = Math.max(0, 1 - distance / 64) ** 2 * 310;
      const windPush = effectiveWind * 145 * depthFactor * (particle.powder ? 0.5 : 1);
      const breezeX = scrollBreeze ? -scrollVx * 0.12 * depthFactor : 0;
      const breezeY = scrollBreeze ? -scrollVy * 0.22 * depthFactor : 0;
      const drift = particle.vx + windPush + breezeX + Math.sin(now / 650 + oldY / 55) * 13;
      particle.x += (drift + Math.sign(dx || 1) * deflection) * dt;
      particle.y += (particle.vy + breezeY + Math.sign(dy) * deflection * 0.16) * dt;

      let landed = false;
      if (activeSnowflakes && activeAccumulation > 0 && (activeAccumulate || activeGround)) {
        for (const bed of activeBeds) {
          if (bed.isGround ? !activeGround : !activeAccumulate) continue;
          // Let some flakes drift in front of the rail and settle on its buttons.
          if (bed === particle.sourceBed || (bed === santaRoof && particle.radius < 1.35)) continue;
          if (particle.background && !bed.isGround) continue;
          const column = Math.floor((particle.x - bed.x) / bed.step);
          if (column < 0 || column >= bed.depth.length) continue;
          const surface = bed.y - bed.depth[column];
          if (oldY <= surface && particle.y >= surface) {
            bed.depth[column] = Math.min(bed.limit * activeAccumulation,
              bed.depth[column] + particle.radius * 0.9 * activeAccumulation);
            landed = true;
            break;
          }
        }
      }
      if (landed || particle.y > height + 12 || particle.x < -60 || particle.x > width + 60) {
        particles[index] = particles.at(-1);
        particles.pop();
      }
    }

    for (let index = tractorSmoke.length - 1; index >= 0; index--) {
      const puff = tractorSmoke[index];
      puff.x += (8 + effectiveWind * 18) * dt;
      puff.y -= 18 * dt;
      puff.r += 5 * dt;
      puff.alpha -= 0.7 * dt;
      if (puff.alpha <= 0.02) {
        tractorSmoke[index] = tractorSmoke.at(-1);
        tractorSmoke.pop();
      }
    }

    for (let index = santaSparkles.length - 1; index >= 0; index--) {
      const spark = santaSparkles[index];
      spark.vy += 120 * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.alpha -= 1.35 * dt;
      if (spark.alpha <= 0.02) {
        santaSparkles[index] = santaSparkles.at(-1);
        santaSparkles.pop();
      }
    }

    for (let index = giftDrops.length - 1; index >= 0; index--) {
      const gift = giftDrops[index];
      const oldY = gift.y;
      gift.x += (Math.sin(animTime * 3 + gift.sway) * 24 + effectiveWind * 45) * dt;
      gift.y += gift.vy * dt;
      let hitY = gift.y >= height - 6 ? height - 6 : Infinity;
      for (const bed of activeBeds) {
        if (bed.isGround) continue;
        if (gift.x >= bed.x && gift.x <= bed.x + bed.span && oldY <= bed.y && gift.y >= bed.y) {
          hitY = bed.y;
          break;
        }
      }
      if (hitY < Infinity) {
        emitSparkles(gift.x, hitY - 4, 8, true);
        giftDrops[index] = giftDrops.at(-1);
        giftDrops.pop();
      } else if (gift.x < -40 || gift.x > width + 40) {
        giftDrops[index] = giftDrops.at(-1);
        giftDrops.pop();
      }
    }

    for (const bed of activeBeds) {
      const depths = bed.depth;
      if (!activeSnowflakes || activeAccumulation === 0) {
        depths.fill(0);
      } else {
        for (let index = bed.next; index < depths.length - 1; index += 2) {
          const delta = depths[index] - depths[index + 1];
          const shift = Math.sign(delta) * Math.max(0, Math.abs(delta) - 0.7) * Math.min(0.48, dt * 12);
          depths[index] -= shift;
          depths[index + 1] += shift;
        }
        bed.next = 1 - bed.next;
        if (activeMelt) for (let index = 0; index < depths.length; index++) {
          depths[index] = Math.max(0, depths[index] - dt * 0.12);
        }
      }

      if (bed.icicles && !bed.isGround) {
        if (activeSnowflakes && activeIcicles && activeAccumulation > 0) {
          const icicles = bed.icicles;
          for (let index = 0; index < icicles.length; index++) {
            const cStart = Math.floor(index * depths.length / icicles.length);
            const cEnd = Math.max(cStart + 1, Math.floor((index + 1) * depths.length / icicles.length));
            let maxDepth = 0;
            for (let col = cStart; col < cEnd; col++) {
              if (depths[col] > maxDepth) maxDepth = depths[col];
            }
            if (maxDepth >= 2.2) {
              const targetLen = bed.icicleMax[index] * Math.min(1.5, activeAccumulation);
              if (icicles[index] < targetLen) icicles[index] = Math.min(targetLen, icicles[index] + dt * 1.4);
            } else if (activeMelt && icicles[index] > 0) {
              icicles[index] = Math.max(0, icicles[index] - dt * 0.5);
            }
          }
        } else {
          bed.icicles.fill(0);
        }
      }

      if (bed.canFreeze && !bed.isGround) {
        let sum = 0;
        for (let index = 0; index < depths.length; index++) sum += depths[index];
        const avgDepth = sum / depths.length;
        if (!activeSnowflakes || avgDepth >= 1.2) {
          bed.frost = Math.min(1, bed.frost + dt * (activeSnowflakes ? 0.14 + avgDepth * 0.04 : 0.22));
        } else if (activeMelt && avgDepth < 0.6) {
          bed.frost = Math.max(0, bed.frost - dt * 0.08);
        }
      } else {
        bed.frost = 0;
      }
    }
  }

  function advanceSnowmanParts(dt) {
    for (let index = snowmanParts.length - 1; index >= 0; index--) {
      const part = snowmanParts[index];
      part.life -= dt;
      if (part.life <= 0) {
        snowmanParts[index] = snowmanParts.at(-1);
        snowmanParts.pop();
        continue;
      }
      const light = part.kind === 'hat' || part.kind === 'scarf';
      part.vy += (light ? 360 : 560) * dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      const groundY = part.floorY - part.r;
      if (part.y >= groundY) {
        part.y = groundY;
        if (Math.abs(part.vy) > 38) {
          part.vy = -part.vy * (light ? 0.28 : 0.46);
          part.vx *= 0.84;
          for (let i = 0; i < 2 && particles.length < MAX_PARTICLES; i++) {
            particles.push({
              x: part.x + (Math.random() - 0.5) * part.r,
              y: part.floorY - 2,
              vx: -part.vx * 0.2 + (Math.random() - 0.5) * 40,
              vy: -20 - Math.random() * 35,
              radius: 0.8 + Math.random() * 1.2,
              powder: true,
            });
          }
        } else {
          part.vy = 0;
          part.vx *= Math.exp(-0.55 * dt);
          part.rot += (part.vx * dt) / Math.max(4, part.r);
        }
      } else {
        part.rot += part.omega * dt;
      }
      if (part.x < part.r) {
        part.x = part.r;
        part.vx = Math.abs(part.vx) * 0.55;
      } else if (part.x > width - part.r) {
        part.x = width - part.r;
        part.vx = -Math.abs(part.vx) * 0.55;
      }
    }
  }

  function advanceSnowman(dt) {
    snowmanPose = undefined;
    builderPose = undefined;
    if (!preferences.snowman || !activeSnowflakes || activeAccumulation === 0 || (!activeGround && !activeAccumulate)) {
      snowmanState = undefined;
      builderRun = undefined;
      return;
    }
    if (!snowmanState && builderRun) {
      builderRun.timer += dt;
      if (builderRun.phase === 'shock') {
        builderPose = {
          x: builderRun.x, y: builderRun.y, facing: builderRun.facing, opacity: 1,
          tool: 'shock', wave: builderRun.timer, tint: '#1f7a56', phase: animTime,
          moving: false, excited: true,
        };
        if (builderRun.timer >= 2.2) {
          builderRun.phase = 'walk_out';
          builderRun.facing = -1;
          builderRun.timer = 0;
        }
        return;
      }
      if (builderRun.phase === 'walk_out') {
        const walkOutSpeed = clamp(width * 0.14, 95, 220) * (0.65 + preferences.santaSpeed * 0.75);
        builderRun.x -= walkOutSpeed * dt;
        if (builderRun.x < -28) {
          builderRun = undefined;
          return;
        }
        builderPose = {
          x: builderRun.x, y: builderRun.y, facing: -1, opacity: 1,
          tool: 'build', wave: 0, tint: '#1f7a56', phase: animTime,
          moving: true, excited: false,
        };
        return;
      }
      builderRun = undefined;
    }
    if (!snowmanState) {
      snowmanWait -= dt;
      if (snowmanWait > 0) return;
      const floorBed = beds.get(floor);
      const candidates = activeBeds.includes(floorBed)
        ? [floorBed]
        : activeBeds.filter(bed => !bed.isGround && bed.span >= 80);
      const pickBest = (minX, maxX) => {
        let pick = null;
        for (const bed of candidates) {
          const windowSize = Math.min(8, bed.depth.length);
          if (windowSize < 3) continue;
          for (let col = 0; col <= bed.depth.length - windowSize; col++) {
            const centerX = bed.x + (col + windowSize / 2) * bed.step;
            if (bed.isGround && width > 240 && (centerX < minX || centerX > maxX)) continue;
            let sum = 0;
            for (let offset = 0; offset < windowSize; offset++) sum += bed.depth[col + offset];
            const avg = sum / windowSize;
            if (avg >= 3.5 && (!pick || avg > pick.avg)) {
              pick = { bed, column: col + Math.floor(windowSize / 2), avg, centerX };
            }
          }
        }
        return pick;
      };
      const best = pickBest(Math.max(70, width * 0.42), Math.min(width - 90, width * 0.74))
        || pickBest(40, width - 160);
      if (!best) {
        snowmanWait = 1.5;
        return;
      }
      snowmanState = { bed: best.bed, column: best.column, progress: 0 };
      if (preferences.santaEnabled && best.bed.isGround) {
        builderRun = {
          phase: 'walk_in',
          x: -24,
          y: best.bed.y,
          targetX: best.centerX,
          standX: Math.max(24, best.centerX - 24),
          facing: 1,
          timer: 0,
        };
      } else {
        builderRun = undefined;
      }
    }

    const { bed, column } = snowmanState;
    if (!activeBeds.includes(bed) || column >= bed.depth.length) {
      snowmanState = undefined;
      if (builderRun) {
        builderRun.phase = 'walk_out';
        builderRun.facing = -1;
      }
      return;
    }
    const start = Math.max(0, column - 3);
    const end = Math.min(bed.depth.length - 1, column + 4);
    let sum = 0;
    for (let index = start; index <= end; index++) sum += bed.depth[index];
    const avgDepth = sum / (end - start + 1);
    if (avgDepth < 1.2) {
      snowmanState.progress -= dt * 0.4;
      if (snowmanState.progress <= 0) {
        snowmanState = undefined;
        snowmanWait = 4;
        if (builderRun) {
          builderRun.phase = 'walk_out';
          builderRun.facing = -1;
        }
        return;
      }
    } else if (builderRun && preferences.santaEnabled && bed.isGround) {
      builderRun.y = bed.y - avgDepth * 0.25;
      builderRun.timer += dt;
      if (builderRun.phase === 'walk_in') {
        const walkInSpeed = clamp(width * 0.14, 95, 220) * (0.65 + preferences.santaSpeed * 0.75);
        builderRun.x = Math.min(builderRun.standX, builderRun.x + walkInSpeed * dt);
        if (builderRun.x >= builderRun.standX) {
          builderRun.phase = 'build';
          builderRun.timer = 0;
        }
        builderPose = {
          x: builderRun.x, y: builderRun.y, facing: 1, opacity: 1,
          tool: 'build', wave: 0, tint: '#1f7a56', phase: animTime,
          moving: true, excited: false,
        };
      } else if (builderRun.phase === 'build') {
        builderRun.x = builderRun.standX;
        snowmanState.progress = Math.min(1, snowmanState.progress + dt / 3.4);
        if (snowmanState.progress >= 1) {
          builderRun.phase = 'admire';
          builderRun.timer = 0;
          if (santaFooter && !tractorRun && tractorWait > 1.6) tractorWait = 1.6;
        }
        builderPose = {
          x: builderRun.x, y: builderRun.y, facing: 1, opacity: 1,
          tool: 'build', wave: 0, tint: '#1f7a56', phase: animTime,
          moving: false, excited: false,
        };
      } else if (builderRun.phase === 'admire') {
        builderRun.x = Math.max(18, builderRun.standX - 8);
        builderPose = {
          x: builderRun.x, y: builderRun.y, facing: 1, opacity: 1,
          tool: 'wave', wave: builderRun.timer, tint: '#1f7a56', phase: animTime,
          moving: false, excited: builderRun.timer < 1.2,
        };
        if (builderRun.timer >= 3.0 && !tractorRun) {
          builderRun.phase = 'walk_out';
          builderRun.facing = -1;
        }
      } else if (builderRun.phase === 'walk_out') {
        const walkOutSpeed = clamp(width * 0.14, 95, 220) * (0.65 + preferences.santaSpeed * 0.75);
        builderRun.x -= walkOutSpeed * dt;
        if (builderRun.x < -28) {
          builderRun = undefined;
        } else {
          builderPose = {
            x: builderRun.x, y: builderRun.y, facing: -1, opacity: 1,
            tool: 'build', wave: 0, tint: '#1f7a56', phase: animTime,
            moving: true, excited: false,
          };
        }
      }
    } else {
      builderRun = undefined;
      snowmanState.progress = Math.min(1, snowmanState.progress + dt / 5.5);
    }
    snowmanPose = {
      x: bed.x + (column + 0.5) * bed.step,
      y: bed.y - avgDepth * 0.35,
      progress: snowmanState.progress,
      color: flakeColor,
    };
  }

  function advanceSleigh(dt) {
    sleighPose = undefined;
    if (!sleighRun) {
      if (!preferences.sleigh || !preferences.santaEnabled || width < 120 || height < 100) return;
      sleighWait -= dt;
      if (sleighWait > 0) return;
      sleighRun = {
        time: 0,
        dir: sleighDir,
        baseY: clamp(height * (0.14 + Math.random() * 0.1), 46, Math.max(56, height * 0.3)),
        duration: clamp(width / 115, 5, 11),
      };
      sleighDir *= -1;
      sleighWait = sleighInterval * (0.85 + Math.random() * 0.4);
      sleighGiftCd = 0.7;
    }
    const run = sleighRun;
    run.time += dt * clamp(preferences.santaSpeed + 0.35, 0.5, 1.2);
    const progress = clamp(run.time / run.duration, 0, 1);
    const startX = run.dir > 0 ? -90 : width + 90;
    const endX = run.dir > 0 ? width + 90 : -90;
    const x = startX + (endX - startX) * progress;
    const y = run.baseY + Math.sin(progress * Math.PI * 2.5) * 14;
    if (particles.length < MAX_PARTICLES && Math.random() < 0.45) {
      particles.push({
        x: x - run.dir * 26,
        y: y - 4 + (Math.random() - 0.5) * 6,
        vx: -run.dir * (18 + Math.random() * 25),
        vy: 12 + Math.random() * 25,
        radius: 0.7 + Math.random() * 1.1,
        powder: true,
      });
    }
    if (activeGifts && x > 30 && x < width - 30) {
      sleighGiftCd -= dt;
      if (sleighGiftCd <= 0) {
        sleighGiftCd = 0.9;
        spawnGift(x - run.dir * 12, y);
      }
    }
    sleighPose = {
      x, y, dir: run.dir, time: run.time,
      opacity: clamp(Math.min(progress, 1 - progress) * 8, 0, 1),
    };
    if (progress >= 1) sleighRun = undefined;
  }

  function advanceSanta(dt) {
    santaPose = undefined;
    patrolPoses = [];
    ropePose = tractorPose = undefined;
    advanceSnowmanParts(dt);
    advanceSnowman(dt);
    advanceSleigh(dt);

    const hasDepth = activeSnowflakes && activeAccumulation > 0;
    if (!santaSurface || !preferences.santaEnabled || (!hasDepth && activeSnowflakes)) {
      santaRun = undefined;
      ropeRun = undefined;
      tractorRun = undefined;
      santaForce = false;
      resetPatrols();
      return;
    }
    const groundBed = activeBeds.includes(beds.get(floor)) ? beds.get(floor) : undefined;
    const motionStep = dt * preferences.santaSpeed;
    if (santaFooter) advanceTractor(dt, motionStep, groundBed);
    if (!activeAccumulate && activeSnowflakes) {
      santaRun = undefined;
      ropeRun = undefined;
      santaForce = false;
      resetPatrols();
      return;
    }
    if (patrols) {
      advancePatrols(motionStep);
      return;
    }
    if (ropeRun) advanceRope(motionStep);

    const allowDry = santaForce || !activeSnowflakes;
    if (!santaRun) {
      if (!santaForce) {
        santaReadyIn -= dt;
        if (santaReadyIn > 0) return;
      }
      const rail = scene.querySelector(santaSurface);
      const bed = beds.get(rail);
      if (!activeBeds.includes(bed) || (!allowDry && !bed.depth.some(depth => depth >= 2))) {
        santaReadyIn = Math.min(santaInterval, 3);
        return;
      }
      santaForce = false;
      const stops = santaDestinations
        ? pageStops(rail, bed)
        : [...rail.querySelectorAll(santaStops)]
          .filter(element => activeBeds.includes(beds.get(element)))
          .sort((a, b) => beds.get(b).x - beds.get(a).x)
          .slice(0, 12);
      santaRun = { rail, stops, time: 0, cleared: 0, stopIndex: -1, stopCleared: 0 };
      if (santaFooter && !ropeRun) prepareRope(santaRun, bed);
      santaReadyIn = santaInterval * (1 + Math.random() * 0.8);
    }

    const run = santaRun;
    const rail = beds.get(run.rail);
    if (!activeBeds.includes(rail)) {
      santaRun = undefined;
      return;
    }
    run.time += motionStep;
    const entrance = 0.75;
    const sweepTime = clamp(rail.span / 82, 6, 16);
    const sweepProgress = clamp((run.time - entrance) / sweepTime, 0, 1);
    const swept = Math.floor(sweepProgress * rail.depth.length);
    shakeSnow(rail, run.cleared, swept);
    run.cleared = swept;

    const first = { x: rail.x - 20, y: rail.y };
    const last = { x: rail.x + rail.span, y: rail.y };
    if (run.time <= sweepTime + entrance) {
      const entered = Math.min(1, run.time / entrance);
      const x = first.x + 20 * entered + rail.span * sweepProgress;
      santaPose = {
        x, y: Math.max(33, rail.y) + Math.sin(run.time * 9) * 1.1, facing: 1,
        phase: animTime, moving: true, airborne: false, excited: santaExcited > 0,
      };
      return;
    }

    const stopTime = 4.8;
    const flightTime = 1.5;
    const elapsed = run.time - sweepTime - entrance;
    const index = Math.floor(elapsed / stopTime);
    if (index >= run.stops.length) {
      santaRun = undefined;
      return;
    }
    const previous = sweepBounds(run.stops[index - 1]);
    const from = index === 0 || !previous ? last : { x: previous.right, y: previous.y };
    const destination = sweepBounds(run.stops[index]);
    const phase = elapsed - index * stopTime;
    if (!destination) return;
    if (run.stopIndex !== index) {
      run.stopIndex = index;
      run.stopCleared = destination.bed
        ? Math.max(0, Math.floor((destination.left - destination.bed.x) / destination.bed.step)) : 0;
    }
    if (phase >= flightTime) {
      const sweep = clamp((phase - flightTime - 0.35) / (stopTime - flightTime - 0.7), 0, 1);
      const x = destination.left + (destination.right - destination.left) * sweep;
      if (destination.bed) {
        const end = Math.floor((x - destination.bed.x) / destination.bed.step) + 1;
        shakeSnow(destination.bed, run.stopCleared, end);
        run.stopCleared = end;
      }
      santaPose = {
        x, y: destination.y, facing: 1,
        opacity: index === run.stops.length - 1 ? clamp((stopTime - phase) / 0.32, 0, 1) : 1,
        phase: animTime, moving: true, airborne: false, excited: santaExcited > 0,
      };
      return;
    }
    const to = { x: destination.left, y: destination.y };
    const progress = phase / flightTime;
    const eased = progress * progress * (3 - 2 * progress);
    const arc = clamp(Math.hypot(to.x - from.x, to.y - from.y) * 0.14, 24, 86);
    santaPose = {
      x: from.x + (to.x - from.x) * eased,
      y: Math.max(30, Math.max(33, from.y) + (Math.max(33, to.y) - Math.max(33, from.y)) * eased
        - Math.sin(progress * Math.PI) * arc),
      facing: Math.sign(to.x - from.x) || 1,
      phase: animTime, moving: true, airborne: true, excited: santaExcited > 0,
    };
  }

  function resetPatrols() {
    navTime = 0;
    navColumn = undefined;
    for (const patrol of pagePatrols) {
      patrol.current = patrol.previous = undefined;
      patrol.time = 0;
      patrol.cleared = 0;
    }
  }

  function advancePatrols(dt) {
    const rail = scene.querySelector(santaSurface);
    const bed = beds.get(rail);
    const nav = activeBeds.includes(bed) ? bed : undefined;
    for (const [index, patrol] of pagePatrols.entries()) {
      const pose = advancePagePatrol(patrol, rail, dt, index);
      if (pose) patrolPoses.push(pose);
    }
    if (santaFooter) {
      if (!ropeRun) prepareRope({ stops: pagePatrols.map(patrol => patrol.current) }, nav ?? { y: 0 });
      advanceRope(dt);
    }
    if (!nav) {
      navTime = 0;
      navColumn = undefined;
      return;
    }
    const duration = clamp(nav.span / 82, 6, 16);
    navTime = (navTime + dt) % (duration * 2);
    const facing = navTime < duration ? 1 : -1;
    const progress = 1 - Math.abs(navTime / duration - 1);
    const column = Math.min(nav.depth.length - 1, Math.floor(progress * nav.depth.length));
    const previous = navColumn ?? column;
    shakeSnow(nav, Math.min(previous, column), Math.max(previous, column) + 1, facing);
    navColumn = column;
    santaPose = {
      x: clamp(nav.x + nav.span * progress, 12, width - 12),
      y: Math.max(33, nav.y), facing, sweep: Math.sin(navTime * 7) * 6,
      phase: animTime, moving: true, airborne: false, excited: santaExcited > 0,
    };
  }

  function advancePagePatrol(patrol, rail, dt, index) {
    const flight = 1.5;
    const duration = 5.2;
    let destination = sweepBounds(patrol.current);
    if (!destination || patrol.time >= duration) {
      const targets = patrolTargets[index]
        .filter(element => !rail?.contains(element) && (index === 1 || !element.matches(patrols.cards)))
        .filter(element => sweepBounds(element));
      const currentIndex = targets.indexOf(patrol.current);
      patrol.previous = destination ? patrol.current : undefined;
      patrol.current = targets[(currentIndex + 1) % targets.length];
      destination = sweepBounds(patrol.current);
      if (!destination) return;
      patrol.time = 0;
      patrol.cleared = Math.max(0, Math.floor((destination.left - destination.bed.x) / destination.bed.step));
    }
    patrol.time += dt;
    const previous = sweepBounds(patrol.previous);
    const fromX = previous?.right ?? destination.left;
    const fromY = previous?.y ?? destination.y;
    const jump = Math.min(1, patrol.time / flight);
    const eased = jump * jump * (3 - 2 * jump);
    const sweep = clamp((patrol.time - flight) / (duration - flight), 0, 1);
    const tint = index === 0 ? '#23756d' : '#5b4c9a';
    if (jump < 1) {
      const arc = clamp(Math.hypot(destination.left - fromX, destination.y - fromY) * 0.15, 20, 92);
      return {
        x: fromX + (destination.left - fromX) * eased,
        y: Math.max(32, fromY + (destination.y - fromY) * eased - Math.sin(jump * Math.PI) * arc),
        facing: Math.sign(destination.left - fromX) || 1, tint,
        phase: animTime + index * 1.7, moving: true, airborne: true, excited: santaExcited > 0,
      };
    }
    const x = destination.left + (destination.right - destination.left) * sweep;
    const end = Math.floor((x - destination.bed.x) / destination.bed.step) + 1;
    shakeSnow(destination.bed, patrol.cleared, end);
    patrol.cleared = end;
    return {
      x, y: Math.max(32, destination.y), facing: 1, tint, sweep: Math.sin(patrol.time * 8) * 6,
      phase: animTime + index * 1.7, moving: true, airborne: false, excited: santaExcited > 0,
    };
  }

  function sweepBounds(element) {
    const bed = beds.get(element);
    if (!activeBeds.includes(bed) || bed.y >= footerEdge || footerElement?.contains(element)) return;
    return { bed, left: Math.max(12, bed.x), right: Math.min(width - 12, bed.x + bed.span), y: bed.y };
  }

  function prepareRope(run, rail) {
    const reserved = new Set([rail, beds.get(floor), ...run.stops.map(stop => beds.get(stop))]);
    const reachable = activeBeds.filter(bed => bed.y > rail.y + 36 && bed.y < footerEdge - 12 && bed !== beds.get(floor));
    const candidates = reachable.filter(bed => !reserved.has(bed));
    const positions = [width * 0.13, width * 0.86];
    const coverage = x => reachable.filter(bed => x >= bed.x && x <= bed.x + bed.span);
    const score = x => coverage(x).reduce((total, bed) => total + (candidates.includes(bed) ? 2 : 1), 0);
    const side = score(positions[1]) > score(positions[0]) ? 1 : 0;
    const anchor = positions[side];
    ropeRun = { wait: patrols ? 0 : 2.5, anchor, stops: coverage(anchor), index: 0, y: 32, cleaning: 0, cleared: 0 };
  }

  function advanceRope(dt) {
    const run = ropeRun;
    run.wait -= dt;
    if (run.wait > 0) return;
    const { anchor } = run;
    const end = Math.min(height - 6, footerEdge - 10);
    if (run.y > end || anchor >= width) {
      ropeRun = undefined;
      return;
    }
    let bed;
    while (run.index < run.stops.length) {
      bed = run.stops[run.index];
      if (activeBeds.includes(bed) && bed.y >= run.y && bed.y < end && anchor >= bed.x && anchor <= bed.x + bed.span) break;
      bed = undefined;
      run.index++;
      run.cleaning = run.cleared = 0;
    }
    const targetY = bed?.y ?? end;
    const speed = Math.max(44, height / 10);
    run.y = Math.min(targetY, run.y + speed * dt);
    let sweep = 0;
    if (bed && run.y === targetY) {
      const first = Math.max(0, Math.floor((anchor - 22 - bed.x) / bed.step));
      const last = Math.min(bed.depth.length, Math.ceil((anchor + 22 - bed.x) / bed.step));
      const hasSnow = run.cleaning > 0 || !activeSnowflakes || bed.depth.subarray(first, last).some(depth => depth >= 0.45);
      if (hasSnow) {
        run.cleaning += dt;
        const progress = clamp(run.cleaning / 2.8, 0, 1);
        const swept = first + Math.floor((last - first) * progress);
        shakeSnow(bed, Math.max(first, run.cleared), swept);
        run.cleared = swept;
        sweep = Math.sin(run.cleaning * 8) * 9;
      }
      if (!hasSnow || run.cleaning >= 2.8) {
        run.index++;
        run.cleaning = run.cleared = 0;
      }
    }
    ropePose = {
      anchor, x: anchor, y: run.y, sweep,
      facing: anchor < width / 2 ? 1 : -1, opacity: clamp((end - run.y) / 25, 0, 1),
      phase: animTime, moving: sweep !== 0, airborne: true, excited: santaExcited > 0,
    };
    if (!bed && run.y === end) ropeRun = undefined;
  }

  function advanceTractor(dt, motionStep, bed) {
    if (!bed || height < 100) {
      tractorRun = undefined;
      return;
    }
    if (!tractorRun) {
      tractorWait -= dt;
      if (!patrols && tractorWait > 0) return;
      if (builderRun && ['walk_in', 'build'].includes(builderRun.phase) && snowmanState && snowmanState.progress < 0.78) {
        return;
      }
      if (!patrols && activeSnowflakes && !bed.depth.some(depth => depth >= 1.5)) {
        tractorWait = 3;
        return;
      }
      tractorRun = { time: 0, cleared: bed.depth.length, wave: tractorWaves };
      tractorWaves = !tractorWaves;
      tractorWait = 24 + Math.random() * 20;
    }
    const run = tractorRun;
    run.time += motionStep;
    const drive = clamp(width / 78, 7, 20);
    const pauseAt = drive * 0.53;
    const pause = run.wave ? 2.6 : 0;
    const stationary = run.time >= pauseAt && run.time < pauseAt + pause;
    const drivingTime = run.time - clamp(run.time - pauseAt, 0, pause);
    const progress = clamp(drivingTime / drive, 0, 1);
    const x = width + 40 - (width + 80) * progress;
    const end = clamp(Math.floor((x - 29 - bed.x) / bed.step), 0, bed.depth.length);
    if (!stationary) {
      shakeSnow(bed, end, run.cleared, -1);
      run.cleared = end;
      tractorSmokeCd -= dt;
      if (tractorSmokeCd <= 0 && tractorSmoke.length < 30 && x > 10 && x < width - 10) {
        tractorSmokeCd = 0.18;
        tractorSmoke.push({ x: x - 13, y: height - 25, r: 2.5, alpha: 0.48 });
      }
    }
    tractorPose = {
      x, y: height - 1, stationary, wave: run.time - pauseAt,
      opacity: clamp((drive + pause + 0.9 - run.time) / 0.9, 0, 1), phase: animTime,
    };
    if (run.time >= drive + pause + 0.9) tractorRun = undefined;
  }

  function stopPoint(element) {
    const bed = beds.get(element);
    if (!activeBeds.includes(bed)) return;
    const visibleLeft = Math.max(0, bed.x);
    const visibleRight = Math.min(width, bed.x + bed.span);
    return { x: (visibleLeft + visibleRight) / 2, y: bed.y };
  }

  function pageStops(rail, bed) {
    const remaining = [...scene.querySelectorAll(santaDestinations)]
      .filter(element => !rail.contains(element) && !footerElement?.contains(element))
      .map(element => ({ element, point: stopPoint(element) }))
      .filter(({ point }) => point && point.y > bed.y + 24 && point.y < Math.min(height - 16, footerEdge));
    const stops = [];
    let from = { x: Math.min(width, bed.x + bed.span), y: bed.y };
    while (remaining.length && stops.length < 5) {
      const distance = ({ point }) => Math.hypot(point.x - from.x, point.y - from.y);
      remaining.sort((a, b) => distance(a) - distance(b));
      const next = remaining.shift();
      if (distance(next) < 56) continue;
      stops.push(next.element);
      from = next.point;
    }
    return stops;
  }

  function shakeSnow(bed, start, end, direction = 1) {
    if (start < end) {
      snapIcicles(bed, start, end);
      bed.frost = Math.max(0, bed.frost - 0.18);
    }
    if (snowmanState && snowmanState.bed === bed && snowmanState.column >= start - 4 && snowmanState.column <= end + 4) {
      popSnowman(direction, { rammed: true });
    }
    for (let index = start; index < Math.min(end, bed.depth.length); index++) {
      const depth = bed.depth[index];
      bed.depth[index] = 0;
      if (depth < 0.45 || index % 2 !== 0 || particles.length >= MAX_PARTICLES) continue;
      particles.push({
        x: bed.x + (index + 0.5) * bed.step,
        y: bed.y - depth,
        vx: direction * (35 + Math.random() * 105),
        vy: -25 - Math.random() * 70,
        radius: 0.8 + Math.random() * 1.8,
        powder: true,
        sourceBed: bed,
      });
    }
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    drawFrost(context, activeBeds, height, width);

    if (activeSnowflakes) {
      context.fillStyle = flakeColor;
      for (const bed of activeBeds) {
        context.beginPath();
        context.moveTo(bed.x, bed.y);
        for (let index = 0; index < bed.depth.length; index++) {
          context.lineTo(bed.x + (index + 0.5) * bed.step, bed.y - bed.depth[index]);
        }
        context.lineTo(bed.x + bed.span, bed.y);
        context.closePath();
        context.fill();
      }
      if (activeIcicles) drawIcicles(context, activeBeds, flakeColor, height);

      if (activeShape === 'circle' && !activeParallax) {
        context.globalAlpha = 0.84;
        context.beginPath();
        for (const { x, y, radius } of particles) {
          context.moveTo(x + radius, y);
          context.arc(x, y, radius, 0, Math.PI * 2);
        }
        context.fill();
      } else {
        const circleBuckets = [[], [], []];
        const crystals = [];
        for (const particle of particles) {
          const layer = particle.layer ?? 1;
          if (particle.crystal) crystals.push(particle);
          else circleBuckets[layer].push(particle);
        }
        context.fillStyle = flakeColor;
        for (let layer = 0; layer < 3; layer++) {
          const bucket = circleBuckets[layer];
          if (!bucket.length) continue;
          context.globalAlpha = activeParallax ? LAYER_ALPHAS[layer] : 0.84;
          context.beginPath();
          for (const { x, y, radius } of bucket) {
            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, Math.PI * 2);
          }
          context.fill();
        }
        if (crystals.length) {
          context.strokeStyle = flakeColor;
          context.lineCap = 'round';
          for (const particle of crystals) {
            context.globalAlpha = activeParallax ? LAYER_ALPHAS[particle.layer ?? 1] : 0.9;
            drawCrystal(context, particle);
          }
        }
      }
    } else if (particles.length) {
      context.fillStyle = flakeColor;
      context.globalAlpha = 0.84;
      context.beginPath();
      for (const { x, y, radius } of particles) {
        context.moveTo(x + radius, y);
        context.arc(x, y, radius, 0, Math.PI * 2);
      }
      context.fill();
    }

    context.globalAlpha = 1;
    if (giftDrops.length) drawGifts(context, giftDrops);
    if (snowmanPose) drawSnowman(context, snowmanPose);
    if (snowmanParts.length) drawSnowmanParts(context, snowmanParts);
    if (builderPose) drawSanta(context, builderPose);
    if (santaPose) drawSanta(context, santaPose);
    for (const pose of patrolPoses) drawSanta(context, pose);
    if (ropePose) drawRopeSanta(context, ropePose);
    if (tractorSmoke.length) drawSmoke(context, tractorSmoke);
    if (tractorPose) drawTractorSanta(context, tractorPose);
    if (sleighPose) drawSleigh(context, sleighPose);
    if (santaSparkles.length) drawSparkles(context, santaSparkles);
  }

  function tick(now) {
    frame = 0;
    if (dirty) measure();
    const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
    previous = now;
    if (width && height) {
      advance(dt, now);
      advanceSanta(dt);
      draw();
    }
    sync();
  }

  function sync() {
    if (running && activeEnabled && !motion.matches && !doc.hidden) {
      if (!frame) frame = view.requestAnimationFrame(tick);
    } else {
      if (frame) view.cancelAnimationFrame(frame);
      frame = previous = 0;
      forgetPointer();
    }
    canvas.hidden = !activeEnabled || motion.matches;
  }

  function start() {
    if (destroyed) return;
    running = true;
    refresh();
    sync();
  }

  function stop() {
    running = false;
    sync();
  }

  function clear() {
    particles.length = 0;
    giftDrops.length = 0;
    tractorSmoke.length = 0;
    santaSparkles.length = 0;
    spawnCredit = 0;
    snowmanState = undefined;
    snowmanPose = undefined;
    snowmanParts.length = 0;
    builderRun = undefined;
    builderPose = undefined;
    for (const bed of beds.values()) {
      bed.depth.fill(0);
      bed.icicles?.fill(0);
      bed.frost = 0;
    }
    context.clearRect(0, 0, width, height);
  }

  function setIntensity(value) {
    if (!Number.isFinite(value)) throw new TypeError('Snowfall intensity must be a finite number.');
    density = clamp(value, 0, 1);
    if (density === 0) spawnCredit = 0;
    if (preferences) {
      preferences.intensity = density;
      panel?.syncIntensity(density);
    }
  }

  function setEnabled(value) {
    preferences.enabled = Boolean(value);
    applyPreferences();
    panel?.syncAll(preferences);
    persistPreferences();
    notifyChange();
  }

  function setWind(value) {
    if (!Number.isFinite(value)) throw new TypeError('Snowfall wind must be a finite number.');
    preferences.wind = clamp(value, -1, 1);
    preferences.preset = 'custom';
    applyPreferences();
    panel?.syncAll(preferences);
    persistPreferences();
    notifyChange();
  }

  function setPreset(name) {
    if (typeof name !== 'string' || !Object.hasOwn(PRESETS, name)) {
      throw new RangeError(`Unknown snowfall preset "${name}". Expected one of: ${Object.keys(PRESETS).join(', ')}.`);
    }
    Object.assign(preferences, PRESETS[name], { preset: name });
    applyPreferences();
    panel?.syncAll(preferences);
    persistPreferences();
    notifyChange();
  }

  function update(patch = {}) {
    if (!patch || typeof patch !== 'object') return;
    if (patch.preset !== undefined) {
      if (patch.preset !== 'custom') {
        if (typeof patch.preset !== 'string' || !Object.hasOwn(PRESETS, patch.preset)) {
          throw new RangeError(`Unknown snowfall preset "${patch.preset}".`);
        }
        Object.assign(preferences, PRESETS[patch.preset], { preset: patch.preset });
      } else {
        preferences.preset = 'custom';
      }
    }
    if (patch.flakeShape !== undefined) {
      if (!VALID_SHAPES.has(patch.flakeShape)) {
        throw new RangeError(`Invalid flakeShape "${patch.flakeShape}".`);
      }
      preferences.flakeShape = patch.flakeShape;
    }
    let modifiedPresetField = false;
    const presetFields = new Set(['intensity', 'accumulation', 'wind', 'gusts', 'flakeShape', 'parallax']);
    const boolKeys = ['enabled', 'snowflakes', 'accumulate', 'ground', 'interactive', 'melt', 'gusts',
      'parallax', 'icicles', 'gifts', 'sleigh', 'snowman', 'santaEnabled'];
    for (const key of boolKeys) {
      if (patch[key] !== undefined) {
        preferences[key] = Boolean(patch[key]);
        if (presetFields.has(key)) modifiedPresetField = true;
      }
    }
    if (patch.freeze !== undefined) {
      activeFreeze = typeof patch.freeze === 'string' ? patch.freeze : Boolean(patch.freeze);
      preferences.freeze = Boolean(activeFreeze);
      refresh();
    }
    if (patch.intensity !== undefined) {
      if (!Number.isFinite(patch.intensity)) throw new TypeError('Snowfall intensity must be a finite number.');
      preferences.intensity = clamp(patch.intensity, 0, 1);
      modifiedPresetField = true;
    }
    if (patch.opacity !== undefined && Number.isFinite(patch.opacity)) {
      preferences.opacity = clamp(patch.opacity, 0, 1);
    }
    if (patch.accumulation !== undefined && Number.isFinite(patch.accumulation)) {
      preferences.accumulation = clamp(patch.accumulation, 0, 2);
      modifiedPresetField = true;
    }
    if (patch.wind !== undefined) {
      if (!Number.isFinite(patch.wind)) throw new TypeError('Snowfall wind must be a finite number.');
      preferences.wind = clamp(patch.wind, -1, 1);
      modifiedPresetField = true;
    }
    if (patch.santaSpeed !== undefined && Number.isFinite(patch.santaSpeed)) {
      preferences.santaSpeed = clamp(patch.santaSpeed, 0.2, 1);
    }
    if (patch.flakeShape !== undefined) modifiedPresetField = true;
    if (modifiedPresetField && patch.preset === undefined) preferences.preset = 'custom';
    if (patch.color !== undefined) flakeColor = String(patch.color);
    if (patch.zIndex !== undefined && Number.isFinite(patch.zIndex)) {
      currentZIndex = patch.zIndex;
      canvas.style.zIndex = String(currentZIndex);
    }
    applyPreferences();
    panel?.syncAll(preferences);
    persistPreferences();
    notifyChange();
  }

  function getState() {
    return {
      running,
      enabled: activeEnabled,
      snowflakes: activeSnowflakes,
      intensity: density,
      opacity: activeOpacity,
      accumulation: activeAccumulation,
      accumulate: activeAccumulate,
      ground: activeGround,
      interactive: activeInteractive,
      melt: activeMelt,
      wind: preferences.wind,
      gusts: preferences.gusts,
      flakeShape: preferences.flakeShape,
      parallax: preferences.parallax,
      icicles: preferences.icicles,
      freeze: activeFreeze,
      gifts: activeGifts,
      sleigh: preferences.sleigh,
      snowman: preferences.snowman,
      santaEnabled: preferences.santaEnabled,
      santaSpeed: preferences.santaSpeed,
      preset: preferences.preset,
      color: flakeColor,
      zIndex: currentZIndex,
      particleCount: particles.length,
    };
  }

  function burst(x, y, count = 16) {
    if (dirty) measure();
    burstAt(x ?? width / 2, y ?? height / 2, count);
  }

  function dropGift(x, y = -12) {
    if (dirty) measure();
    spawnGift(x, y);
  }

  function triggerGust(strength = 0.85, duration = 3.5) {
    const validStrength = Number.isFinite(strength) ? clamp(strength, -1.5, 1.5) : 0.85;
    const validDuration = Number.isFinite(duration) ? clamp(duration, 0.2, 20) : 3.5;
    manualGust = { strength: validStrength, duration: validDuration, remaining: validDuration };
  }

  function triggerSanta() {
    if (santaSurface) {
      preferences.santaEnabled = true;
      santaForce = true;
      santaReadyIn = 0;
      panel?.syncAll(preferences);
    } else if (preferences.sleigh) {
      triggerSleigh();
    }
  }

  function triggerSleigh() {
    if (destroyed) return;
    if (dirty) measure();
    if (width < 60 || height < 60) return;
    sleighRun = {
      time: 0,
      dir: sleighDir,
      baseY: clamp(height * (0.14 + Math.random() * 0.1), 46, Math.max(56, height * 0.3)),
      duration: clamp(width / 115, 5, 11),
    };
    sleighDir *= -1;
    sleighGiftCd = 0.6;
  }

  function applyPreferences() {
    if (activeAccumulation !== preferences.accumulation) {
      activeAccumulation = preferences.accumulation;
      for (const bed of beds.values()) {
        for (let index = 0; index < bed.depth.length; index++) {
          bed.depth[index] = Math.min(bed.depth[index], bed.limit * activeAccumulation);
        }
      }
      refresh();
    }
    if (activeAccumulate !== preferences.accumulate || activeGround !== preferences.ground
      || activeEnabled !== preferences.enabled || activeSnowflakes !== preferences.snowflakes
      || Boolean(activeFreeze) !== preferences.freeze) {
      if (typeof activeFreeze !== 'string') activeFreeze = preferences.freeze;
      refresh();
    }
    ({
      enabled: activeEnabled,
      snowflakes: activeSnowflakes,
      opacity: activeOpacity,
      accumulate: activeAccumulate,
      ground: activeGround,
      interactive: activeInteractive,
      melt: activeMelt,
      wind: activeWind,
      gusts: activeGusts,
      flakeShape: activeShape,
      parallax: activeParallax,
      icicles: activeIcicles,
      gifts: activeGifts,
    } = preferences);
    if (activeShape === 'circle' && !activeParallax) {
      for (const particle of particles) {
        particle.crystal = false;
        particle.background = false;
      }
    }
    setIntensity(preferences.intensity);
    canvas.style.opacity = String(activeOpacity);
    if (!activeInteractive) forgetPointer();
    sync();
  }

  function destroy() {
    if (destroyed) return;
    stop();
    destroyed = true;
    listeners.abort();
    resize.disconnect();
    mutations.disconnect();
    clear();
    beds.clear();
    observed.clear();
    activeBeds = [];
    panel?.remove();
    canvas.remove();
  }

  view.addEventListener('resize', refresh, eventOptions);
  doc.addEventListener('scroll', event => {
    refresh();
    if (!scrollBreeze || !activeEnabled || !running) return;
    const scrollTarget = event.target;
    if (scrollTarget === doc || scrollTarget === doc.documentElement || scrollTarget === doc.body) {
      const x = view.scrollX || 0;
      const y = view.scrollY || 0;
      const dx = clamp(x - lastWinScrollX, -120, 120);
      const dy = clamp(y - lastWinScrollY, -120, 120);
      lastWinScrollX = x;
      lastWinScrollY = y;
      scrollVx = clamp(scrollVx + dx * 6, -650, 650);
      scrollVy = clamp(scrollVy + dy * 6, -650, 650);
    } else if (scrollTarget && typeof scrollTarget.scrollLeft === 'number') {
      const prev = scrollPositions.get(scrollTarget) ?? { x: 0, y: 0 };
      const x = scrollTarget.scrollLeft;
      const y = scrollTarget.scrollTop;
      const dx = clamp(x - prev.x, -120, 120);
      const dy = clamp(y - prev.y, -120, 120);
      scrollPositions.set(scrollTarget, { x, y });
      scrollVx = clamp(scrollVx + dx * 6, -650, 650);
      scrollVy = clamp(scrollVy + dy * 6, -650, 650);
    }
  }, { ...eventOptions, capture: true, passive: true });
  doc.addEventListener('visibilitychange', sync, eventOptions);
  doc.addEventListener('transitionend', refresh, { ...eventOptions, capture: true });
  motion.addEventListener('change', sync, eventOptions);
  doc.addEventListener('pointermove', event => {
    if (activeInteractive && activeEnabled) movePointer(event);
  }, { ...eventOptions, passive: true });
  doc.addEventListener('pointerdown', event => {
    if (!activeInteractive || !activeEnabled || !running) return;
    if (panel?.containsEvent(event)) return;
    const px = event.clientX - left;
    const py = event.clientY - top;
    pointer = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    const hit = hitSantaAt(px, py, 30);
    if (hit) {
      santaExcited = 1.6;
      emitSparkles(hit.x, hit.y - 16, 10, true);
      if (activeGifts) spawnGift(hit.x, Math.max(-10, hit.y - 80));
    }
    if (bursts) burstAt(px, py, 14);
  }, { ...eventOptions, passive: true });
  doc.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') forgetPointer();
  }, { ...eventOptions, passive: true });
  doc.addEventListener('pointercancel', forgetPointer, { ...eventOptions, passive: true });
  view.addEventListener('blur', forgetPointer, eventOptions);
  doc.documentElement.addEventListener('pointerleave', forgetPointer, eventOptions);
  doc.body.append(canvas);

  if (settingsEnabled) {
    panel = mountSettings({
      doc,
      values: preferences,
      showSanta: Boolean(santaSurface),
      showSleigh: Boolean(sleighConfig),
      showSnowman: Boolean(snowmanOption || santa?.snowman),
      showGifts: Boolean(santaSurface || sleighConfig || activeGifts),
      position: settingsPosition,
      theme: settingsTheme,
      label: settingsLabel,
      clear,
      applyPreset: name => {
        if (name === 'custom') {
          preferences.preset = 'custom';
          persistPreferences();
          notifyChange();
        } else if (Object.hasOwn(PRESETS, name)) {
          setPreset(name);
        }
      },
      change: (key, value) => {
        preferences.intensity = density;
        preferences[key] = value;
        if (key === 'freeze') activeFreeze = Boolean(value);
        if (['intensity', 'accumulation', 'wind', 'gusts', 'flakeShape', 'parallax'].includes(key)) {
          preferences.preset = 'custom';
        }
        applyPreferences();
        panel?.syncAll(preferences);
        persistPreferences();
        notifyChange();
      },
    });
  }
  applyPreferences();
  start();
  return {
    start, stop, clear, refresh, setIntensity, setEnabled, setWind, setPreset,
    update, getState, burst, dropGift, triggerGust, triggerSanta, triggerSleigh, destroy,
  };
}

function drawCrystal(context, { x, y, radius, angle = 0 }) {
  const arm = Math.max(2.6, radius * 2.1);
  const branch = arm * 0.42;
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.lineWidth = Math.max(0.75, radius * 0.42);
  context.beginPath();
  for (let spoke = 0; spoke < 3; spoke++) {
    const theta = (spoke * Math.PI) / 3;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    context.moveTo(-arm * cos, -arm * sin);
    context.lineTo(arm * cos, arm * sin);
    if (arm >= 3.2) {
      for (const dir of [-1, 1]) {
        const bx = arm * 0.56 * cos * dir;
        const by = arm * 0.56 * sin * dir;
        const leftAngle = theta + (dir > 0 ? 0.65 : Math.PI - 0.65);
        const rightAngle = theta - (dir > 0 ? 0.65 : -Math.PI + 0.65);
        context.moveTo(bx, by);
        context.lineTo(bx + Math.cos(leftAngle) * branch, by + Math.sin(leftAngle) * branch);
        context.moveTo(bx, by);
        context.lineTo(bx + Math.cos(rightAngle) * branch, by + Math.sin(rightAngle) * branch);
      }
    }
  }
  context.stroke();
  context.restore();
}

function drawIcicles(context, activeBeds, color, height) {
  context.save();
  context.fillStyle = color;
  for (const bed of activeBeds) {
    if (bed.isGround || !bed.icicles) continue;
    const step = bed.span / bed.icicles.length;
    for (let index = 0; index < bed.icicles.length; index++) {
      const length = bed.icicles[index];
      if (length < 0.8) continue;
      const tipY = Math.min(height, bed.y + length);
      const cx = bed.x + (index + 0.5) * step;
      const halfWidth = clamp(length * 0.22, 1.8, 3.6);
      context.globalAlpha = 0.72;
      context.beginPath();
      context.moveTo(cx - halfWidth, bed.y);
      context.lineTo(cx, tipY);
      context.lineTo(cx + halfWidth, bed.y);
      context.closePath();
      context.fill();
      context.globalAlpha = 0.35;
      context.beginPath();
      context.moveTo(cx - halfWidth * 0.35, bed.y);
      context.lineTo(cx, tipY - 1);
      context.lineTo(cx + halfWidth * 0.1, bed.y);
      context.closePath();
      context.fill();
    }
  }
  context.restore();
}

function drawFrost(context, activeBeds, height, width) {
  context.save();
  for (const bed of activeBeds) {
    if (bed.isGround || !bed.frost || bed.frost <= 0.02 || bed.height < 8) continue;
    const f = bed.frost;
    const bx = Math.max(0, bed.x);
    const right = Math.min(width, bed.x + bed.span);
    const bw = right - bx;
    const bh = Math.min(bed.height, height - bed.y);
    if (bw < 10 || bh < 8) continue;

    const topGlow = context.createLinearGradient(bx, bed.y, bx, bed.y + Math.min(28, bh));
    topGlow.addColorStop(0, `rgba(198, 236, 255, ${(0.24 * f).toFixed(3)})`);
    topGlow.addColorStop(1, 'rgba(198, 236, 255, 0)');
    context.fillStyle = topGlow;
    context.fillRect(bx, bed.y, bw, Math.min(28, bh));

    context.strokeStyle = `rgba(186, 230, 255, ${(0.55 * f).toFixed(3)})`;
    context.lineWidth = 1.4;
    context.strokeRect(bx + 0.75, bed.y + 0.75, Math.max(1, bw - 1.5), Math.max(1, bh - 1.5));

    const frond = Math.min(18, bw * 0.25, bh * 0.4) * f;
    if (frond >= 3) {
      context.strokeStyle = `rgba(220, 244, 255, ${(0.72 * f).toFixed(3)})`;
      context.lineWidth = 1;
      for (const [cx, cy, sx, sy] of [
        [bx, bed.y, 1, 1],
        [right, bed.y, -1, 1],
        [bx, bed.y + bh, 1, -1],
        [right, bed.y + bh, -1, -1],
      ]) {
        context.beginPath();
        context.moveTo(cx, cy);
        context.lineTo(cx + sx * frond, cy + sy * frond * 0.6);
        context.moveTo(cx + sx * frond * 0.35, cy + sy * frond * 0.21);
        context.lineTo(cx + sx * frond * 0.7, cy + sy * frond * 0.08);
        context.moveTo(cx + sx * frond * 0.35, cy + sy * frond * 0.21);
        context.lineTo(cx + sx * frond * 0.2, cy + sy * frond * 0.65);
        context.stroke();
      }
    }
  }
  context.restore();
}

function drawGifts(context, gifts) {
  context.save();
  for (const gift of gifts) {
    const gx = Math.round(gift.x);
    const gy = Math.round(gift.y);
    context.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    context.lineWidth = 0.9;
    context.beginPath();
    context.moveTo(gx - 7, gy - 12);
    context.lineTo(gx - 4, gy - 3);
    context.moveTo(gx + 7, gy - 12);
    context.lineTo(gx + 4, gy - 3);
    context.stroke();

    context.fillStyle = '#f2f7ff';
    context.beginPath();
    context.arc(gx, gy - 12, 8, Math.PI, 0);
    context.closePath();
    context.fill();

    context.fillStyle = gift.color;
    context.fillRect(gx - 5, gy - 4, 10, 9);
    context.fillStyle = gift.ribbon;
    context.fillRect(gx - 1, gy - 4, 2, 9);
    context.fillRect(gx - 5, gy - 0.5, 10, 2);
  }
  context.restore();
}

function drawSmoke(context, puffs) {
  context.save();
  for (const puff of puffs) {
    context.fillStyle = `rgba(220, 232, 246, ${clamp(puff.alpha, 0, 1).toFixed(2)})`;
    context.beginPath();
    context.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawSparkles(context, sparkles) {
  context.save();
  for (const spark of sparkles) {
    context.globalAlpha = clamp(spark.alpha, 0, 1);
    context.strokeStyle = spark.color;
    context.lineWidth = 1.1;
    const s = spark.size;
    context.beginPath();
    context.moveTo(spark.x - s, spark.y);
    context.lineTo(spark.x + s, spark.y);
    context.moveTo(spark.x, spark.y - s);
    context.lineTo(spark.x, spark.y + s);
    context.stroke();
  }
  context.restore();
}

function drawSnowman(context, { x, y, progress, color }) {
  if (progress <= 0.02) return;
  context.save();
  context.translate(Math.round(x), Math.round(y));
  const baseScale = clamp(progress / 0.4, 0, 1);
  const midScale = clamp((progress - 0.3) / 0.35, 0, 1);
  const headScale = clamp((progress - 0.62) / 0.35, 0, 1);

  const drawBall = (cy, r, scale) => {
    if (scale <= 0) return;
    context.fillStyle = color;
    context.beginPath();
    context.arc(0, cy, r * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(130, 165, 200, 0.35)';
    context.lineWidth = 1;
    context.stroke();
  };

  drawBall(-9, 10, baseScale);
  if (midScale > 0) {
    drawBall(-23, 7.5, midScale);
    if (midScale > 0.6) {
      context.fillStyle = '#252b38';
      context.beginPath();
      context.arc(0, -25, 1.1, 0, Math.PI * 2);
      context.arc(0, -21, 1.1, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#6c4932';
      context.lineWidth = 1.4;
      context.beginPath();
      context.moveTo(-7 * midScale, -24);
      context.lineTo(-14 * midScale, -29);
      context.moveTo(7 * midScale, -24);
      context.lineTo(14 * midScale, -29);
      context.stroke();
    }
  }
  if (headScale > 0) {
    drawBall(-34, 5.5, headScale);
    if (headScale > 0.7) {
      context.fillStyle = '#d93848';
      context.fillRect(-5, -30, 10, 2.5);
      context.fillRect(2, -30, 2.5, 6);
      context.fillStyle = '#252b38';
      context.beginPath();
      context.arc(-2, -35.5, 0.9, 0, Math.PI * 2);
      context.arc(2, -35.5, 0.9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#f07c2e';
      context.beginPath();
      context.moveTo(0, -34);
      context.lineTo(6, -33.2);
      context.lineTo(0, -32.2);
      context.closePath();
      context.fill();
      context.fillStyle = '#222938';
      context.fillRect(-6, -39.5, 12, 2);
      context.fillRect(-4, -46, 8, 6.5);
      context.fillStyle = '#d93848';
      context.fillRect(-4, -41, 8, 1.5);
    }
  }
  context.restore();
}

function drawSnowmanParts(context, parts) {
  for (const part of parts) {
    const alpha = clamp(part.life / Math.min(1, part.maxLife), 0, 1);
    if (alpha <= 0) continue;
    context.save();
    context.translate(Math.round(part.x), Math.round(part.y));
    context.rotate(part.rot);
    context.globalAlpha = alpha;
    if (part.kind === 'base' || part.kind === 'mid' || part.kind === 'head') {
      context.fillStyle = part.color;
      context.beginPath();
      context.arc(0, 0, part.r, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(130, 165, 200, 0.4)';
      context.lineWidth = 1;
      context.stroke();
      if (part.kind === 'mid') {
        context.fillStyle = '#252b38';
        context.beginPath();
        context.arc(0, -2, 1.1, 0, Math.PI * 2);
        context.arc(0, 2, 1.1, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#6c4932';
        context.lineWidth = 1.4;
        context.beginPath();
        context.moveTo(-7, -1);
        context.lineTo(-14, -6);
        context.moveTo(7, -1);
        context.lineTo(14, -6);
        context.stroke();
      } else if (part.kind === 'head') {
        context.fillStyle = '#252b38';
        context.beginPath();
        context.arc(-2, -1.5, 0.9, 0, Math.PI * 2);
        context.arc(2, -1.5, 0.9, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#f07c2e';
        context.beginPath();
        context.moveTo(0, 0);
        context.lineTo(6, 0.8);
        context.lineTo(0, 1.8);
        context.closePath();
        context.fill();
      }
    } else if (part.kind === 'hat') {
      context.fillStyle = '#222938';
      context.fillRect(-6, 0, 12, 2);
      context.fillRect(-4, -6.5, 8, 6.5);
      context.fillStyle = '#d93848';
      context.fillRect(-4, -1.5, 8, 1.5);
    } else if (part.kind === 'scarf') {
      context.fillStyle = '#d93848';
      context.fillRect(-5, -2, 10, 2.5);
      context.fillRect(2, -2, 2.5, 6);
    }
    context.restore();
  }
}

function drawSleigh(context, { x, y, dir, time, opacity }) {
  context.save();
  context.translate(Math.round(x), Math.round(y));
  context.scale(dir, 1);
  context.globalAlpha = opacity;

  // Runners
  context.strokeStyle = '#e6b84c';
  context.lineWidth = 1.8;
  context.beginPath();
  context.moveTo(-26, 0);
  context.lineTo(4, 0);
  context.quadraticCurveTo(10, 0, 12, -5);
  context.moveTo(-20, 0);
  context.lineTo(-18, -5);
  context.moveTo(-4, 0);
  context.lineTo(-4, -5);
  context.stroke();

  // Sleigh body
  context.fillStyle = '#b92638';
  context.beginPath();
  context.moveTo(-25, -14);
  context.lineTo(-18, -5);
  context.lineTo(6, -5);
  context.quadraticCurveTo(10, -10, 4, -14);
  context.lineTo(-4, -14);
  context.lineTo(-8, -10);
  context.lineTo(-19, -10);
  context.closePath();
  context.fill();
  context.fillStyle = '#e6b84c';
  context.fillRect(-20, -11, 24, 1.5);

  // Mini Santa seated
  context.fillStyle = '#dc3947';
  context.beginPath();
  context.arc(-12, -14, 5, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#f6bd96';
  context.beginPath();
  context.arc(-11, -20, 3.8, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#fff4e9';
  context.beginPath();
  context.arc(-9.5, -18.5, 3.2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#dc3947';
  context.beginPath();
  context.moveTo(-15, -22);
  context.quadraticCurveTo(-17, -29, -9, -26);
  context.lineTo(-7, -22);
  context.closePath();
  context.fill();

  // Reins
  context.strokeStyle = '#e6b84c';
  context.lineWidth = 0.9;
  context.beginPath();
  context.moveTo(-6, -15);
  context.lineTo(25, -12);
  context.lineTo(44, -12);
  context.stroke();

  // Two galloping reindeer
  for (const [rx, lead] of [[24, false], [44, true]]) {
    const offset = lead ? 0 : 1.4;
    const bob = Math.sin(time * 9 + offset) * 2;
    const stride = Math.sin(time * 14 + offset) * 3.2;
    context.save();
    context.translate(rx, -4 + bob);
    context.fillStyle = '#7e5234';
    context.beginPath();
    context.ellipse(0, -6, 6, 3.2, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#623d25';
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(-4, -3);
    context.lineTo(-5 - stride, 3);
    context.moveTo(4, -3);
    context.lineTo(5 + stride, 3);
    context.stroke();
    context.fillStyle = '#7e5234';
    context.beginPath();
    context.ellipse(6, -10, 3, 2.2, -0.3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#c5a57e';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(5, -12);
    context.lineTo(4, -16);
    context.moveTo(4, -14);
    context.lineTo(7, -15);
    context.stroke();
    if (lead) {
      context.fillStyle = 'rgba(255, 76, 76, 0.35)';
      context.beginPath();
      context.arc(9, -10, 3.6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ff4242';
      context.beginPath();
      context.arc(9, -10, 1.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
  context.restore();
}

function mountSettings({
  doc, values, showSanta, showSleigh, showSnowman, showGifts, position, theme, label, clear, applyPreset, change,
}) {
  const host = doc.createElement('div');
  host.setAttribute('data-snowfall-settings', '');
  host.setAttribute('data-position', position);
  host.setAttribute('data-theme', theme);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host {
        all: initial;
        position: fixed;
        z-index: 60;
        font: 14px/1.4 system-ui, sans-serif;
        --sf-bg-light: #f6f9fe;
        --sf-bg-dark: #192333;
        --sf-border-light: #c3d0e3;
        --sf-border-dark: #465469;
        --sf-text-light: #162235;
        --sf-text-dark: #f0f4fb;
        --sf-accent-light: #1d5fc4;
        --sf-accent-dark: #83baff;
        --sf-bg: var(--sf-bg-dark);
        --sf-border: var(--sf-border-dark);
        --sf-text: var(--sf-text-dark);
        --sf-accent: var(--sf-accent-dark);
      }
      :host([data-position="bottom-right"]) { inset-inline-end: 16px; inset-block-end: 16px; }
      :host([data-position="bottom-left"]) { inset-inline-start: 16px; inset-block-end: 16px; }
      :host([data-position="top-right"]) { inset-inline-end: 16px; inset-block-start: 16px; }
      :host([data-position="top-left"]) { inset-inline-start: 16px; inset-block-start: 16px; }
      :host([data-theme="dark"]) {
        color-scheme: only dark;
        --sf-bg: var(--sf-bg-dark); --sf-border: var(--sf-border-dark);
        --sf-text: var(--sf-text-dark); --sf-accent: var(--sf-accent-dark);
      }
      :host([data-theme="light"]) {
        color-scheme: only light;
        --sf-bg: var(--sf-bg-light); --sf-border: var(--sf-border-light);
        --sf-text: var(--sf-text-light); --sf-accent: var(--sf-accent-light);
      }
      :host([data-theme="auto"]) {
        color-scheme: light dark;
        --sf-bg: var(--sf-bg-light); --sf-border: var(--sf-border-light);
        --sf-text: var(--sf-text-light); --sf-accent: var(--sf-accent-light);
      }
      @media (prefers-color-scheme: dark) {
        :host([data-theme="auto"]) {
          --sf-bg: var(--sf-bg-dark); --sf-border: var(--sf-border-dark);
          --sf-text: var(--sf-text-dark); --sf-accent: var(--sf-accent-dark);
        }
      }
      @supports (color: light-dark(white, black)) {
        :host([data-theme="auto"]) {
          --sf-bg: light-dark(var(--sf-bg-light), var(--sf-bg-dark));
          --sf-border: light-dark(var(--sf-border-light), var(--sf-border-dark));
          --sf-text: light-dark(var(--sf-text-light), var(--sf-text-dark));
          --sf-accent: light-dark(var(--sf-accent-light), var(--sf-accent-dark));
        }
      }
      button, summary, .panel, select {
        border: 1px solid var(--sf-border);
        background: var(--sf-bg);
        color: var(--sf-text);
        border-radius: 10px;
      }
      button, summary { font: inherit; padding: 8px 12px; cursor: pointer; }
      select { font: inherit; padding: 3px 6px; border-radius: 6px; accent-color: var(--sf-accent); }
      summary { list-style: none; width: max-content; margin-inline-start: auto; }
      :host([data-position$="-left"]) summary { margin-inline-start: 0; margin-inline-end: auto; }
      summary::-webkit-details-marker { display: none; }
      .panel {
        box-sizing: border-box; position: absolute; inset-inline-end: 0; bottom: calc(100% + 8px);
        width: min(17.5rem, calc(100vw - 32px)); max-height: calc(100dvh - 76px); overflow: auto;
        padding: 14px; display: grid; gap: 10px; box-shadow: 0 12px 36px #0005;
        color: var(--sf-text); accent-color: var(--sf-accent);
      }
      :host([data-position$="-left"]) .panel { inset-inline-start: 0; inset-inline-end: auto; }
      :host([data-position^="top-"]) .panel { bottom: auto; top: calc(100% + 8px); }
      label { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      label.slider { display: grid; grid-template-columns: 1fr auto; }
      input { accent-color: var(--sf-accent); }
      input[type=range] { grid-column: span 2; width: 100%; margin: 0; }
      output { font-variant-numeric: tabular-nums; }
      :focus-visible { outline: 2px solid var(--sf-accent); outline-offset: 2px; }
    </style>
    <details>
      <summary></summary>
      <div class="panel">
        <label>Enabled <input type="checkbox" name="enabled"></label>
        <label>Snowflakes <input type="checkbox" name="snowflakes"></label>
        <label>Preset
          <select name="preset">
            <option value="custom">Custom</option>
            <option value="gentle">Gentle</option>
            <option value="normal">Normal</option>
            <option value="flurries">Flurries</option>
            <option value="blizzard">Blizzard</option>
          </select>
        </label>
        <label class="slider">Intensity <output aria-hidden="true"></output>
          <input type="range" name="intensity" min="0" max="100"></label>
        <label class="slider">Opacity <output aria-hidden="true"></output>
          <input type="range" name="opacity" min="0" max="100"></label>
        <label class="slider">Accumulation <output aria-hidden="true"></output>
          <input type="range" name="accumulation" min="0" max="200"></label>
        <label class="slider">Wind <output aria-hidden="true"></output>
          <input type="range" name="wind" min="-100" max="100"></label>
        <label>Wind gusts <input type="checkbox" name="gusts"></label>
        <label>Flake style
          <select name="flakeShape">
            <option value="circle">Circles</option>
            <option value="crystal">Crystals</option>
            <option value="mixed">Mixed</option>
          </select>
        </label>
        <label>Depth parallax <input type="checkbox" name="parallax"></label>
        <label>Hanging icicles <input type="checkbox" name="icicles"></label>
        <label>Element frost <input type="checkbox" name="freeze"></label>
        <label>Collect on elements <input type="checkbox" name="accumulate"></label>
        <label>Collect at the bottom <input type="checkbox" name="ground"></label>
        <label>React to pointer <input type="checkbox" name="interactive"></label>
        <label>Melt over time <input type="checkbox" name="melt"></label>
        ${showSanta ? `<label>Mini Santa <input type="checkbox" name="santaEnabled"></label>
        <label class="slider">Santa speed <output aria-hidden="true"></output>
          <input type="range" name="santaSpeed" min="20" max="100"></label>` : ''}
        ${showSleigh ? `<label>Flying sleigh <input type="checkbox" name="sleigh"></label>` : ''}
        ${showSnowman ? `<label>Snowman <input type="checkbox" name="snowman"></label>` : ''}
        ${showGifts ? `<label>Gift drops <input type="checkbox" name="gifts"></label>` : ''}
        <button type="button">Clear snow</button>
      </div>
    </details>`;

  const details = root.querySelector('details');
  const summary = root.querySelector('summary');
  summary.textContent = label;
  details.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      summary.focus();
      event.stopPropagation();
    }
  });
  root.querySelector('button').addEventListener('click', clear);

  for (const input of root.querySelectorAll('input')) {
    const key = input.name;
    if (input.type === 'checkbox') {
      input.checked = Boolean(values[key]);
      input.addEventListener('change', () => change(key, input.checked));
    } else {
      updateSlider(input, values[key]);
      input.addEventListener('input', () => {
        const value = input.valueAsNumber / 100;
        updateSlider(input, value);
        change(key, value);
      });
    }
  }
  for (const select of root.querySelectorAll('select')) {
    const key = select.name;
    select.value = values[key];
    select.addEventListener('change', () => {
      if (key === 'preset') applyPreset(select.value);
      else change(key, select.value);
    });
  }

  function syncAll(nextValues) {
    for (const input of root.querySelectorAll('input')) {
      const key = input.name;
      if (input.type === 'checkbox') input.checked = Boolean(nextValues[key]);
      else updateSlider(input, nextValues[key]);
    }
    for (const select of root.querySelectorAll('select')) {
      select.value = nextValues[select.name];
    }
  }

  doc.body.append(host);
  return {
    remove: () => host.remove(),
    containsEvent: event => Boolean(event.composedPath?.().includes(host) || host.contains(event.target)),
    syncIntensity: value => updateSlider(root.querySelector('[name=intensity]'), value),
    syncAll,
  };
}

function updateSlider(input, value) {
  if (!input) return;
  const percent = Math.round(value * 100);
  input.value = String(percent);
  input.setAttribute('aria-valuetext', percent + '%');
  input.previousElementSibling.value = percent + '%';
}

function drawSanta(context, {
  x, y, facing, opacity = 1, tool = 'broom', wave = 0, sweep = 0, tint = '#ab2435',
  phase = 0, moving = false, airborne = false, excited = false,
}) {
  context.save();
  context.translate(Math.round(x), Math.round(y));
  context.scale(facing, 1);
  context.globalAlpha = opacity;
  const stride = moving && !airborne ? Math.sin(phase * 14) : 0;
  const bob = moving && !airborne
    ? -Math.abs(stride) * 1.4
    : (excited ? -Math.abs(Math.sin(phase * 16)) * 4.5 : 0);
  const hatSway = Math.sin(phase * 6) * 2.2 + (airborne ? -2.5 : 0);

  const oval = (color, cx, cy, rx, ry) => {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  };

  oval('#562338', -8, -12 + bob, 5, 7);
  oval(tint, 0, -9 + bob, 8, 7);
  oval('#251d2b', -4 - stride * 2.5, -2 + (airborne ? -2 : Math.max(0, stride) * -1.4), 4, 2);
  oval('#251d2b', 5 + stride * 2.5, -2 + (airborne ? -1 : Math.max(0, -stride) * -1.4), 4, 2);
  context.fillStyle = '#302229';
  context.fillRect(-7, -8 + bob, 14, 2);
  context.fillStyle = '#ffcc69';
  context.fillRect(-1, -9 + bob, 3, 4);

  oval('#f6bd96', 1, -19 + bob, 6, 6);
  oval('#f28f8f', 3.2, -18.2 + bob, 1.4, 0.9);
  oval('#fff4e9', 2, -16 + bob, 6, 4);
  const blinking = Math.floor(phase * 1.3) % 6 === 0 && (phase * 1.3) % 1 < 0.12;
  if (blinking) {
    context.fillStyle = '#332633';
    context.fillRect(3, -20.2 + bob, 2.2, 0.8);
  } else {
    oval('#332633', 4, -20 + bob, 0.85, 1);
  }
  if (tool === 'wave') {
    context.strokeStyle = '#943a43';
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(3, -17.5 + bob, 2.6, 0.1, Math.PI - 0.1);
    context.stroke();
  } else if (tool === 'shock') {
    context.fillStyle = '#943a43';
    context.beginPath();
    context.arc(3.5, -16.8 + bob, 1.4, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = '#dc3947';
  context.beginPath();
  context.moveTo(-6, -23 + bob);
  context.quadraticCurveTo(-9 + hatSway, -34 + bob, 1, -30 + bob);
  context.lineTo(8, -23 + bob);
  context.closePath();
  context.fill();
  oval('#fff4e9', -7 + hatSway * 0.7, -29 + bob + hatSway * 0.25, 2.6, 2.6);
  oval('#fff4e9', 0, -23 + bob, 7, 2);

  if (tool === 'wave') {
    const hand = 13 + Math.sin(wave * 9) * 4;
    context.strokeStyle = '#dc3947';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(5, -12 + bob);
    context.lineTo(10, -17 + bob);
    context.lineTo(hand, -24 + bob);
    context.stroke();
    oval('#fff4e9', hand, -24 + bob, 2.6, 2.8);
  } else if (tool === 'build') {
    const pat = Math.sin(phase * 11) * 2.6;
    context.strokeStyle = tint;
    context.lineWidth = 3.5;
    context.beginPath();
    context.moveTo(4, -12 + bob);
    context.lineTo(11, -13 + bob + pat);
    context.stroke();
    oval('#fff4e9', 12, -13 + bob + pat, 2.4, 2.4);
    oval('#ffffff', 14.5, -13 + bob + pat, 2.2, 2.2);
  } else if (tool === 'shock') {
    const waveY = -25 + bob + Math.sin(phase * 20) * 2.5;
    context.strokeStyle = tint;
    context.lineWidth = 3.5;
    context.beginPath();
    context.moveTo(5, -12 + bob);
    context.lineTo(10, waveY);
    context.moveTo(-5, -12 + bob);
    context.lineTo(-9, waveY);
    context.stroke();
    oval('#fff4e9', 10, waveY, 2.4, 2.4);
    oval('#fff4e9', -9, waveY, 2.4, 2.4);
    context.fillStyle = '#ffd85a';
    context.fillRect(0, -43 + bob, 2.4, 7);
    context.fillRect(0, -34 + bob, 2.4, 2.4);
  } else if (tool === 'broom' || tool === 'rope') {
    context.strokeStyle = '#9c613f';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(8, -12 + bob);
    context.lineTo(16 + sweep, -1);
    context.stroke();
    oval('#eac07e', 17 + sweep, -1, 4, 2);
    oval('#fff4e9', 8, -11 + bob, 2.5, 2.5);
    if (tool === 'rope') oval('#fff4e9', -3, -15 + bob, 2.5, 2.5);
    if (excited) {
      const waveY = -21 + bob + Math.sin(phase * 18) * 3;
      context.strokeStyle = '#dc3947';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(-5, -12 + bob);
      context.lineTo(-10, waveY);
      context.stroke();
      oval('#fff4e9', -10, waveY, 2.2, 2.2);
    }
  }
  context.restore();
}

function drawRopeSanta(context, pose) {
  context.save();
  context.globalAlpha = pose.opacity * 0.85;
  context.strokeStyle = '#d6b189';
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(pose.anchor, 0);
  context.lineTo(pose.anchor, pose.y - 13);
  context.stroke();
  context.restore();
  drawSanta(context, { ...pose, tool: 'rope' });
}

function drawTractorSanta(context, { x, y, stationary, wave, opacity, phase = 0 }) {
  drawSanta(context, { x: x + 8, y: y - 12, facing: -1, opacity, tool: stationary ? 'wave' : 'drive', wave, phase });
  context.save();
  context.translate(Math.round(x), Math.round(y));
  context.globalAlpha = opacity;

  const beam = context.createLinearGradient(-24, -13, -72, -13);
  beam.addColorStop(0, 'rgba(255, 225, 160, 0.2)');
  beam.addColorStop(1, 'rgba(255, 225, 160, 0)');
  context.fillStyle = beam;
  context.beginPath();
  context.moveTo(-24, -15);
  context.lineTo(-72, -24);
  context.lineTo(-72, -2);
  context.lineTo(-24, -11);
  context.closePath();
  context.fill();

  context.fillStyle = '#236b6a';
  context.fillRect(-23, -18, 24, 11);
  context.fillRect(-17, -9, 43, 5);
  context.fillStyle = '#64c4a5';
  context.fillRect(-23, -18, 23, 3);
  context.fillStyle = '#22313d';
  context.fillRect(-14, -24, 3, 7);
  context.fillStyle = '#ffe1a0';
  context.fillRect(-24, -15, 3, 4);
  for (const [wheelX, radius] of [[-16, 5], [14, 8]]) {
    for (const [r, color] of [[radius, '#1a202a'], [radius * 0.49, '#bd9f68']]) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(wheelX, -radius, r, 0, Math.PI * 2);
      context.fill();
    }
    if (!stationary) {
      const angle = x / radius;
      context.fillStyle = '#51433e';
      context.fillRect(wheelX + Math.cos(angle) * radius * 0.32 - 1,
        -radius + Math.sin(angle) * radius * 0.32 - 1, 2, 2);
    }
  }
  context.fillStyle = '#96b7cc';
  context.beginPath();
  context.moveTo(-25, -9);
  context.lineTo(-34, 0);
  context.lineTo(-25, 0);
  context.lineTo(-22, -9);
  context.fill();
  context.restore();
}

globalThis.SnowfallOverlay = { createSnowfall, PRESETS };

const currentScript = typeof document !== 'undefined' ? document.currentScript : null;
if (currentScript && currentScript.hasAttribute('data-snowfall-auto')) {
  const autoOptions = {};
  const attr = name => currentScript.getAttribute(name);
  const flag = name => currentScript.hasAttribute(name) && attr(name) !== 'false';
  if (attr('data-preset')) autoOptions.preset = attr('data-preset');
  if (attr('data-intensity') !== null) {
    const val = Number(attr('data-intensity'));
    if (Number.isFinite(val)) autoOptions.intensity = val;
  }
  if (attr('data-wind') !== null) {
    const val = Number(attr('data-wind'));
    if (Number.isFinite(val)) autoOptions.wind = val;
  }
  if (attr('data-color')) autoOptions.color = attr('data-color');
  if (attr('data-flake-shape')) autoOptions.flakeShape = attr('data-flake-shape');
  if (attr('data-snowflakes') === 'false') autoOptions.snowflakes = false;
  if (flag('data-icicles')) autoOptions.icicles = true;
  if (flag('data-freeze')) autoOptions.freeze = true;
  if (flag('data-gifts')) autoOptions.gifts = true;
  if (flag('data-sleigh')) autoOptions.sleigh = true;
  if (flag('data-snowman')) autoOptions.snowman = true;
  if (flag('data-parallax')) autoOptions.parallax = true;
  if (flag('data-gusts')) autoOptions.gusts = true;
  if (attr('data-settings') === 'false') {
    autoOptions.settings = false;
  } else if (attr('data-theme') || attr('data-position') || attr('data-label')) {
    autoOptions.settings = {};
    if (attr('data-theme')) autoOptions.settings.theme = attr('data-theme');
    if (attr('data-position')) autoOptions.settings.position = attr('data-position');
    if (attr('data-label')) autoOptions.settings.label = attr('data-label');
  }
  const boot = () => {
    globalThis.SnowfallOverlay.instance = createSnowfall(autoOptions);
  };
  if (document.body) boot();
  else document.addEventListener('DOMContentLoaded', boot, { once: true });
}
})();
