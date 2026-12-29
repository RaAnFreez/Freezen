import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), "utf8");

describe("Frezen Frosted Atmosphere UI", () => {
  const landing = read("public/index.html");
  const dashboard = read("public/dashboard/index.html");
  const dashboardMain = read("public/dashboard/main.js");
  const login = read("public/login.html");
  const styles = read("public/frezen-atmosphere.css");

  it("loads the shared visual layer on landing, login, and Script dashboard", () => {
    const href = 'href="/frezen-atmosphere.css?v=frezen-frost-01"';
    expect(landing).toContain(href);
    expect(dashboard).toContain(href);
    expect(login).toContain(href);
    expect(dashboard.indexOf(href)).toBeGreaterThan(dashboard.indexOf('href="/frezen-soft-ui.css'));
  });

  it("keeps the Script dashboard structure and adds only decorative atmosphere", () => {
    expect(dashboardMain).toContain('class="shell-atmosphere" aria-hidden="true"');
    expect(dashboardMain).toContain('id="sidebar"');
    expect(dashboardMain).toContain('id="nav"');
    expect(dashboardMain).toContain('id="content"');
    expect(dashboardMain).toContain("function select(id)");
    expect(dashboardMain).toContain("renderSection(id)");
  });

  it("defines responsive glass surfaces and restrained light effects", () => {
    expect(styles).toContain("--frezen-frost-surface");
    expect(styles).toContain("backdrop-filter:blur");
    expect(styles).toContain("radial-gradient");
    expect(styles).toContain(".key-grid");
    expect(styles).toContain(".lua-grid");
    expect(styles).toContain(".delivery-grid");
    expect(styles).toContain(".provider-list");
    expect(styles).toContain(".service-list");
    expect(styles).toContain("@media(max-width:640px)");
    expect(styles).toContain("@media(prefers-reduced-motion:reduce)");
    expect(styles).not.toContain("WebGLRenderer");
    expect(styles).not.toContain("three.module.js");
    expect(styles).not.toContain("perspective:");
  });

  it("preserves the existing public and authentication routes", () => {
    expect(landing).toContain('href="/login?next=%2Fdashboard%2F"');
    expect(landing).toContain('href="/ai"');
    expect(dashboard).toContain('src="/dashboard/main.js?v=script-delivery-v1"');
    expect(login).toContain("/api/v1/auth/login");
    expect(login).toContain("/api/v1/auth/verify");
  });
});
