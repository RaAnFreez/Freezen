import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("Frezen landing page responsive behavior and motion", () => {
  const html = read("public/index.html");
  const css = read("public/landing.css");
  const js = read("public/landing.js");

  it("supports mobile navigation with an accessible expanded state", () => {
    expect(html).toContain('id="menuToggle"');
    expect(html).toContain('aria-controls="mobileNav"');
    expect(html).toContain('id="mobileNav"');
    expect(js).toContain('menuToggle.setAttribute("aria-expanded", String(opening))');
    expect(js).toContain('event.key === "Escape"');
  });

  it("uses responsive layouts and visible keyboard focus", () => {
    expect(css).toContain("@media(max-width:820px)");
    expect(css).toContain("@media(max-width:600px)");
    expect(css).toContain(":focus-visible");
    expect(css).toContain(".skip-link:focus");
  });

  it("reveals content on scroll without hiding it when motion is reduced", () => {
    expect(html).toContain("data-reveal");
    expect(js).toContain("IntersectionObserver");
    expect(js).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(".has-motion [data-reveal].is-visible");
  });

  it("provides responsive touch-sized actions and non-blocking interactions", () => {
    expect(css).toContain("min-height: 54px");
    expect(css).toContain("min-height: 49px");
    expect(js).toContain("setPreview(\"script\")");
    expect(js).toContain("closeMobileNav(false)");
  });

  it("animates background atmosphere without introducing 3D camera code", () => {
    expect(css).toContain(".pro-ambient");
    expect(css).toContain("animation:pro-drift-a");
    expect(css).toContain("animation:pro-orbit");
    expect(css).toContain("@keyframes pro-sweep");
    expect(css).toContain("prefers-reduced-motion:reduce");
    expect(html).not.toContain("<canvas");
  });

  it("does not retain obsolete room-tour controls or camera behavior", () => {
    expect(html).not.toContain("tourPrevious");
    expect(html).not.toContain("tourNext");
    expect(html).not.toContain("Free Orbit");
    expect(html).not.toContain("id=\"tourScene\"");
    expect(js).not.toContain("scrollProgress");
    expect(js).not.toContain("camera");
  });
});
