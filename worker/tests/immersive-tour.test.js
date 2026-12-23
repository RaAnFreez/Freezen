import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("Frezen realistic scroll-driven room tour", () => {
  const html = read("public/index.html");
  const css = read("public/immersive-tour.css");
  const js = read("public/immersive-tour.js");

  it("uses a pinned Three.js module and a WebGL canvas", () => {
    expect(html).toContain("three@0.188.0/build/three.module.js");
    expect(html).toContain('id="tourScene"');
    expect(html).toContain('type="module" src="/immersive-tour.js');
    expect(js).toContain('from "three/addons/loaders/GLTFLoader.js"');
    expect(js).toContain("new THREE.WebGLRenderer");
  });

  it("loads real Poly Haven glTF assets and room PBR materials", () => {
    expect(js).toContain("vintage_day_bed_1k.gltf");
    expect(js).toContain("drawer_cabinet_1k.gltf");
    expect(js).toContain("metal_office_desk_1k.gltf");
    expect(js).toContain("classic_laptop_1k.gltf");
    expect(js).toContain("potted_plant_01_1k.gltf");
    expect(js).toContain("wood_floor_diff_1k.jpg");
    expect(js).toContain("white_plaster_02_diff_1k.jpg");
    expect(html).toContain("3D MODELS & MATERIALS FROM POLY HAVEN");
  });

  it("includes the blueprint fold intro, scroll chapters, and deterministic debug hook", () => {
    expect(html).toContain('id="tourIntro"');
    expect(html).toContain('id="chapter-wardrobe"');
    expect(html).toContain('id="chapter-bed"');
    expect(html).not.toContain('id="chapter-desk"');
    expect(html).toContain('id="chapter-laptop"');
    expect(js).toContain("function applyIntro(t)");
    expect(js).toContain("function interpolateKeyframes(progress)");
    expect(js).toContain("window.__sceneDebug");
    expect(js).toContain("setIntroTime(seconds)");
    expect(js).toContain("getChapterScrollCenter(index)");
  });

  it("provides Android chapter buttons, free orbit handoff, and reduced motion", () => {
    expect(html).toContain('id="tourPrevious"');
    expect(html).toContain('id="tourNext"');
    expect(html).toContain('id="tourFreeOrbit"');
    expect(html).toContain('id="tourReturn"');
    expect(js).toContain("setFreeOrbit(true)");
    expect(js).toContain("setFreeOrbit(false)");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(js).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    expect(js).toContain('window.matchMedia("(pointer: coarse)")');
  });
});