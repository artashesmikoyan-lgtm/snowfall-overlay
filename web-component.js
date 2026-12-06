import { createSnowfall } from './index.js';

const BaseElement = typeof HTMLElement === 'function' ? HTMLElement : class {};

const STRUCTURAL_ATTRS = new Set([
  'scope', 'surfaces', 'storage-key', 'settings', 'theme', 'position', 'label',
  'santa-surface', 'santa-buttons', 'santa-cards', 'santa-footer', 'santa-speed',
]);

function readBool(el, name) {
  if (!el.hasAttribute(name)) return undefined;
  return el.getAttribute(name) !== 'false';
}

function readNum(el, name) {
  if (!el.hasAttribute(name)) return undefined;
  const val = Number(el.getAttribute(name));
  return Number.isFinite(val) ? val : undefined;
}

function readOptions(el) {
  const options = {};
  if (el.getAttribute('scope') === 'element') options.target = el;
  if (el.hasAttribute('surfaces')) options.surfaces = el.getAttribute('surfaces');
  if (el.hasAttribute('preset')) options.preset = el.getAttribute('preset');
  if (el.hasAttribute('color')) options.color = el.getAttribute('color');
  if (el.hasAttribute('flake-shape')) options.flakeShape = el.getAttribute('flake-shape');
  if (el.hasAttribute('storage-key')) {
    const key = el.getAttribute('storage-key');
    options.storageKey = key === 'false' ? false : key;
  }

  for (const [attr, key] of [
    ['intensity', 'intensity'],
    ['wind', 'wind'],
    ['opacity', 'opacity'],
    ['accumulation', 'accumulation'],
  ]) {
    const val = readNum(el, attr);
    if (val !== undefined) options[key] = val;
  }

  for (const [attr, key] of [
    ['enabled', 'enabled'],
    ['snowflakes', 'snowflakes'],
    ['gusts', 'gusts'],
    ['parallax', 'parallax'],
    ['icicles', 'icicles'],
    ['gifts', 'gifts'],
    ['sleigh', 'sleigh'],
    ['snowman', 'snowman'],
  ]) {
    const val = readBool(el, attr);
    if (val !== undefined) options[key] = val;
  }

  if (el.hasAttribute('freeze')) {
    const raw = el.getAttribute('freeze');
    options.freeze = raw === 'false' ? false : (raw === '' || raw === 'true' ? true : raw);
  }

  if (el.getAttribute('settings') === 'false') {
    options.settings = false;
  } else if (el.hasAttribute('theme') || el.hasAttribute('position') || el.hasAttribute('label')) {
    options.settings = {};
    if (el.hasAttribute('theme')) options.settings.theme = el.getAttribute('theme');
    if (el.hasAttribute('position')) options.settings.position = el.getAttribute('position');
    if (el.hasAttribute('label')) options.settings.label = el.getAttribute('label');
  }

  const santaSurface = el.getAttribute('santa-surface');
  if (santaSurface) {
    const santa = { surface: santaSurface };
    const buttons = el.getAttribute('santa-buttons');
    const cards = el.getAttribute('santa-cards');
    const footer = el.getAttribute('santa-footer');
    const speed = readNum(el, 'santa-speed');
    if (buttons || cards) santa.patrols = { buttons: buttons || '', cards: cards || '' };
    if (footer) santa.crew = { footer };
    if (speed !== undefined) santa.speed = speed;
    options.santa = santa;
  }

  return options;
}

export class SnowfallOverlayElement extends BaseElement {
  static get observedAttributes() {
    return [
      'preset', 'intensity', 'wind', 'opacity', 'accumulation', 'color',
      'flake-shape', 'snowflakes', 'gusts', 'parallax', 'icicles', 'freeze',
      'gifts', 'sleigh', 'snowman', 'settings', 'theme', 'position', 'label',
      'enabled', 'surfaces', 'storage-key', 'scope',
      'santa-surface', 'santa-buttons', 'santa-cards', 'santa-footer', 'santa-speed',
    ];
  }

  constructor() {
    super();
    this.instance = null;
  }

  connectedCallback() {
    if (this.instance) return;
    this.instance = createSnowfall(readOptions(this));
  }

  disconnectedCallback() {
    this.instance?.destroy();
    this.instance = null;
  }

  attributeChangedCallback(name) {
    if (!this.instance) return;
    if (STRUCTURAL_ATTRS.has(name)) {
      this.instance.destroy();
      this.instance = createSnowfall(readOptions(this));
      return;
    }
    this.instance.update(readOptions(this));
  }
}

export function defineSnowfallElement(tagName = 'snowfall-overlay') {
  if (typeof customElements !== 'undefined' && !customElements.get(tagName)) {
    customElements.define(tagName, SnowfallOverlayElement);
  }
}

defineSnowfallElement();
