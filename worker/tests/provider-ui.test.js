import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');

const hasDashboardAsset = (html, asset) => new RegExp(`/dashboard/${asset}\\?v=(?:provider-getkey-v|key-control-v)\\d+`).test(html);

describe('Provider and Service dashboard scope', () => {
  it('keeps configured key links owned by Service and Provider free of link configuration', () => {
    const html = read('public/dashboard/index.html');
    const main = read('public/dashboard/main.js');
    const provider = read('public/dashboard/provider-panel.js');
    const services = read('public/dashboard/service-panel.js');
    const safe = read('public/dashboard/safelinku-panel.js');

    expect(hasDashboardAsset(html, 'provider-panel.js')).toBe(true);
    expect(hasDashboardAsset(html, 'service-panel.js')).toBe(true);
    expect(main).toContain("['provider','Penyedia'");
    expect(main).toContain("['services','Layanan'");
    expect(main).toContain("services: 'services'");
    expect(main).toContain("provider: 'provider'");

    expect(provider).toContain('Buat penyedia');
    expect(provider).toContain('service_id');
    expect(provider).toContain('Integrasi SafeLinkU');
    expect(provider).not.toContain('Custom slug');
    expect(provider).not.toContain('Generated key link');
    expect(provider).not.toContain('/get-key/');

    expect(services).toContain('Layanan baru');
    expect(services).toContain('Slug layanan');
    expect(services).toContain('Tautan yang dikonfigurasi');
    expect(services).toContain('/get-key/');
    expect(services).toContain('Salin');
    expect(services).toContain('Mode tanpa kunci');

    expect(safe).not.toContain('Partner Programs');
  });
});
