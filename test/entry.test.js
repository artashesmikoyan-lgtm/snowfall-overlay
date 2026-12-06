import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { createSnowfall, PRESETS } from 'snowfall-overlay';
import { SnowfallOverlayElement, defineSnowfallElement } from 'snowfall-overlay/web-component';
import { snowfall as svelteSnowfall } from 'snowfall-overlay/svelte';

test('ESM entry can be imported on the server', () => {
  assert.equal(typeof createSnowfall, 'function');
  assert.throws(() => createSnowfall(), /document body/);
  assert.throws(() => createSnowfall({ preset: 'hurricane' }), /Unknown snowfall preset/);
  assert.throws(() => createSnowfall({ flakeShape: 'hexagon' }), /Invalid flakeShape/);
});

test('PRESETS defines expected weather presets', () => {
  assert.deepEqual(Object.keys(PRESETS), ['gentle', 'normal', 'flurries', 'blizzard']);
  assert.equal(PRESETS.blizzard.gusts, true);
  assert.equal(PRESETS.gentle.parallax, true);
  assert.equal(PRESETS.normal.flakeShape, 'circle');
});

test('classic script exposes the same entry point and presets', async () => {
  const sandbox = {};
  runInNewContext(await readFile(new URL('../browser.js', import.meta.url), 'utf8'), sandbox);
  assert.equal(typeof sandbox.SnowfallOverlay.createSnowfall, 'function');
  assert.deepEqual(Object.keys(sandbox.SnowfallOverlay.PRESETS), ['gentle', 'normal', 'flurries', 'blizzard']);
});

test('framework wrappers are SSR-importable and packaged files exist', async () => {
  assert.equal(typeof SnowfallOverlayElement, 'function');
  assert.equal(typeof defineSnowfallElement, 'function');
  assert.equal(typeof svelteSnowfall, 'function');
  defineSnowfallElement(); // safe no-op without customElements

  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  for (const file of pkg.files) {
    await access(new URL(`../${file}`, import.meta.url));
  }
});
