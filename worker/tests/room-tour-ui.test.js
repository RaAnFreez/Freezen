import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

describe('Frezen landing room tour assets', () => {
  const html = read('public/index.html');
  const css = read('public/immersive-tour.css');
  const js = read('public/immersive-tour.js');

  it('replaces the previous geometric room with the Three.js scene', () => {
    expect(html).toContain('id="tourScene"');
    expect(html).toContain('/immersive-tour.css');
    expect(html).toContain('/immersive-tour.js');
    expect(html).not.toContain('id="roomTour"');
  });

  it('keeps the existing Script and Pixel Lab routes', () => {
    expect(html).toContain('href="/login?next=%2Fdashboard%2F"');
    expect(html).toContain('href="/ai"');
  });

  it('provides the room chapters, Android controls, and free-orbit return', () => {
    expect(html).toContain('id="chapter-wardrobe"');
    expect(html).toContain('id="chapter-bed"');
    expect(html).toContain('id="chapter-laptop"');
    expect(html).not.toContain('id="chapter-desk"');
    expect(html).not.toContain('data-goto-chapter="4"');
    expect(html).toContain('id="tourPrevious"');
    expect(html).toContain('id="tourNext"');
    expect(html).toContain('id="tourFreeOrbit"');
    expect(html).toContain('id="tourReturn"');
    expect(css).toContain('.chapter-rail');
    expect(js).toContain('setFreeOrbit(true)');
    expect(js).toContain('setFreeOrbit(false)');
  });

  it('keeps the wardrobe and bed camera in one position while changing only the look direction', () => {
    expect(js).toContain('holdToNext:true');
    expect(js).toContain('pos:a.holdToNext ? new THREE.Vector3(...a.pos) : vector("pos")');
    expect(js).toContain('target:[1.10,1.04,-.12]');
    expect(js).toContain('target:[-.78,.72,.12]');
  });

  it('finishes the camera tour directly at the front of the laptop', () => {
    expect(js).toContain('rotation:0, scale:.6');
    expect(js).toContain('pos:[.02,1.38,-.42], target:[.47,1.08,-1.48]');
    expect(js).toContain('String(chapters.length).padStart(2, "0")');
    expect(html).toContain('LAPTOP CLOSE-UP');
    expect(html).toContain('id="laptopPowerAction"');
    expect(html).not.toContain('THE DESK');
    expect(js).not.toContain('deskPowerAction');
  });

  it('waits for real furniture models before starting the floorplan intro', () => {
    expect(js).toContain('function startTourWhenReady()');
    expect(js).toContain('if (!furnitureReady || !uiInitialized || tourStarted) return;');
    expect(js).toContain('startTourWhenReady();');
    expect(js).toContain('18000');
    expect(js).toContain('position:[.47,.78,-1.47]');
    expect(html).toContain('id="introStart" type="button" disabled');
    expect(js).toContain('introPhase.textContent = "00 / MENYIAPKAN RUANG";');
  });

  it('loads actual glTF props and PBR room materials', () => {
    expect(js).toContain('vintage_day_bed_1k.gltf');
    expect(js).toContain('drawer_cabinet_1k.gltf');
    expect(js).toContain('metal_office_desk_1k.gltf');
    expect(js).toContain('classic_laptop_1k.gltf');
    expect(js).toContain('wood_floor_diff_1k.jpg');
    expect(js).toContain('white_plaster_02_diff_1k.jpg');
  });
});