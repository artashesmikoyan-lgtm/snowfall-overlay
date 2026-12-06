import { readFile, writeFile } from 'node:fs/promises';

const source = await readFile(new URL('../index.js', import.meta.url), 'utf8');

const autoInit = `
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
`;

await writeFile(
  new URL('../browser.js', import.meta.url),
  `(() => {\n'use strict';\n${source.replace(/^export /gm, '')}\nglobalThis.SnowfallOverlay = { createSnowfall, PRESETS };\n${autoInit}})();\n`,
);
