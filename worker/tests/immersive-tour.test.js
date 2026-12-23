import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("Frezen modern 2D landing page", () => {
  const html = read("public/index.html");
  const css = read("public/landing.css");
  const js = read("public/landing.js");

  it("loads the dedicated landing assets without a 3D runtime", () => {
    expect(html).toContain('href="/landing.css?v=frezen-editorial-03"');
    expect(html).toContain('src="/landing.js?v=frezen-editorial-03"');
    expect(html).not.toContain("immersive-tour");
    expect(html).not.toContain("importmap");
    expect(html).not.toContain("<canvas");
    expect(html).not.toContain("three.module.js");
    expect(js).not.toContain("THREE.");
    expect(js).not.toContain("WebGLRenderer");
    expect(css).not.toContain("perspective");
    expect(css).not.toContain("rotateY");
    expect(css).not.toContain("translate3d");
  });

  it("presents the Frezen value proposition and keeps existing workspace routes", () => {
    expect(html).toContain("Semua yang kamu bangun,");
    expect(html).toContain("dalam kendalimu.");
    expect(html).toContain('href="/login?next=%2Fdashboard%2F"');
    expect(html).toContain('href="/ai"');
    expect(html).toContain('id="platform"');
    expect(html).toContain('id="workflow"');
    expect(html).toContain('id="workspace"');
  });

  it("shows the product areas without fabricated metrics or testimonials", () => {
    expect(html).toContain("Script workspace");
    expect(html).toContain("Lisensi dan akses, tetap terkontrol.");
    expect(html).toContain("Pixel Lab");
    expect(html).toContain("Security");
    expect(html).not.toContain("testimonials");
    expect(html).not.toContain("trusted by 10,000");
    expect(html).toContain("Ilustrasi antarmuka");
  });

  it("exposes an accessible interactive Script and Pixel Lab preview", () => {
    expect(html).toContain('data-preview-tab="script" aria-pressed="true"');
    expect(html).toContain('data-preview-tab="pixel" aria-pressed="false"');
    expect(html).toContain('data-preview-panel="script"');
    expect(html).toContain('data-preview-panel="pixel" hidden');
    expect(js).toContain("function setPreview(name)");
    expect(js).toContain('tab.setAttribute("aria-pressed", String(selected))');
  });

  it("uses a layered animated 2D background without WebGL", () => {
    expect(html).toContain('class="pro-ambient"');
    expect(html).toContain('class="pro-blob pro-blob-a"');
    expect(css).toContain("@keyframes pro-drift-a");
    expect(css).toContain("@keyframes pro-orbit");
    expect(css).toContain("@keyframes pro-sweep");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(css).not.toContain("perspective");
    expect(css).not.toContain("rotateY");
    expect(css).not.toContain("translate3d");
  });

  it("keeps the public landing page indexable", () => {
    expect(html).toContain('<meta name="robots" content="index,follow">');
    expect(html).toContain('name="description"');
    expect(html).toContain("<title>Frezen");
  });
});
