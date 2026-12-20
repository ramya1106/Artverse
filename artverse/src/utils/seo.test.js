import test from 'node:test';
import assert from 'node:assert/strict';
import { wallpaperPath, parseWallpaperParams, listingMeta, artworkAlt, canonicalUrl } from './seo.js';

test('listing paths and params agree and refuse unknown values', () => {
  assert.equal(wallpaperPath('Mobile', 'All'), '/wallpapers/mobile');
  assert.equal(wallpaperPath('Desktop', 'Live Wallpapers'), '/wallpapers/desktop/live-wallpapers');
  assert.equal(wallpaperPath('Mobile', 'Epic'), null);
  assert.deepEqual(parseWallpaperParams({ device: 'desktop', category: 'top' }), { device: 'Desktop', category: 'Top' });
  assert.deepEqual(parseWallpaperParams({ device: 'mobile' }), { device: 'Mobile', category: 'All' });
  for (const bad of [{ device: 'tablet' }, { device: 'mobile', category: 'epic' }, { device: 'constructor' }, undefined, {}]) assert.equal(parseWallpaperParams(bad), null);
});

test('every listing has its own title', () => {
  const titles = new Set();
  for (const device of ['Mobile', 'Desktop']) for (const category of ['All', 'Top', 'Premium', 'Live Wallpapers']) titles.add(listingMeta({ device, category }).title);
  assert.equal(titles.size, 8);
});

test('alt text comes from the artwork and is never empty', () => {
  assert.equal(artworkAlt({ title: 'Sunset', device: 'Mobile', category: 'Top', mediaType: 'image' }), 'Sunset - mobile wallpaper on Artverse');
  assert.equal(artworkAlt({ title: '', keywords: ['neon', 'rain'], device: 'Desktop', category: 'Premium', mediaType: 'image' }), 'neon, rain premium desktop wallpaper on Artverse');
  assert.equal(artworkAlt({ title: 'Loop', mediaType: 'video', category: 'Live Wallpapers' }), 'Loop - live wallpaper on Artverse');
  assert.match(artworkAlt({ category: 'Top', device: 'Mobile', mediaType: 'image' }), /^Digital art mobile wallpaper/);
  assert.equal(artworkAlt(null), 'Artverse artwork');
});

test('canonical addresses use the public domain', () => {
  assert.equal(canonicalUrl('/about'), 'https://artversestore.in/about');
});
