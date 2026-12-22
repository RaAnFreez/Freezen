import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

describe('Frezen immersive room landing page', () => {
  const html = read('public/index.html');
  const css = read('public/room-tour.css');
  const js = read('public/room-tour.js');

  it('loads the room tour without replacing existing workspace destinations', () => {
    expect(html).toContain('/room-tour.css');
    expect(html).toContain('/room-tour.js');
    expect(html).toContain('id="roomTour"');
    expect(html).not.toContain('powerButton.addEventListener');
    expect(html).not.toContain("getElementById('heroVisual')");
    expect(html).toContain('href="/login?next=%2Fdashboard%2F"');
    expect(html).toContain('href="/ai"');
  });

  it('provides the four camera stops and Android step controls', () => {
    expect(html).toContain('data-room-stop="0"');
    expect(html).toContain('data-room-stop="1"');
    expect(html).toContain('data-room-stop="2"');
    expect(html).toContain('data-room-stop="3"');
    expect(html).toContain('id="frCameraPrevious"');
    expect(html).toContain('id="frCameraNext"');
    expect(js).toContain("window.addEventListener('scroll', updateFromScroll");
    expect(js).toContain("window.matchMedia('(pointer: coarse)')");
  });

  it('exposes wardrobe and bed information plus the interactive 3D laptop', () => {
    expect(html).toContain('data-room-panel="wardrobe"');
    expect(html).toContain('data-room-panel="bed"');
    expect(html).toContain('id="frLaptopPower"');
    expect(html).toContain('id="frScreenOn"');
    expect(html).toContain('data-room-action="desk"');
    expect(js).toContain("openDetail('wardrobe')");
    expect(js).toContain("openDetail('bed')");
    expect(js).toContain('setLaptopPower(true)');
  });

  it('uses a perspective room scene and provides reduced-motion support', () => {
    expect(css).toContain('perspective:1050px');
    expect(css).toContain('.fr-room-world');
    expect(css).toContain('.fr-wardrobe');
    expect(css).toContain('.fr-bed');
    expect(css).toContain('.fr-laptop-display');
    expect(css).toContain('@media(prefers-reduced-motion:reduce)');
  });
});