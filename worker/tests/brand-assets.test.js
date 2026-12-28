import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file));
const readText = (file) => read(file).toString("utf8");

function pngMetadata(buffer) {
  expect(buffer.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  let offset = 8;
  const chunks = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    chunks.push(type);
    offset += length + 12;
    if (type === "IEND") break;
  }
  return { width, height, chunks };
}

describe("Frezen brand assets", () => {
  it("ships optimized transparent logo and mark PNGs in the Worker asset directory", () => {
    const logo = pngMetadata(read("public/assets/brand/frezen-logo-horizontal.png"));
    const mark = pngMetadata(read("public/assets/brand/frezen-mark.png"));
    expect(logo.width).toBe(278);
    expect(logo.height).toBe(84);
    expect(mark.width).toBe(128);
    expect(mark.height).toBe(128);
    expect(logo.chunks).toContain("tRNS");
    expect(mark.chunks).toContain("tRNS");
  });

  it("uses the horizontal logo across landing, login, Script, and Pixel Lab", () => {
    const logoUrl = "/assets/brand/frezen-logo-horizontal.png?v=brand-01";
    for (const file of [
      "public/index.html",
      "public/login.html",
      "public/dashboard/main.js",
      "public/ai.html",
    ]) {
      expect(readText(file), file).toContain(logoUrl);
    }
  });

  it("uses the Frezen mark as the favicon on public and utility pages", () => {
    const iconUrl = "/assets/brand/frezen-mark.png?v=brand-01";
    for (const file of [
      "public/index.html",
      "public/login.html",
      "public/dashboard/index.html",
      "public/ai.html",
      "public/setup-owner.html",
    ]) {
      expect(readText(file), file).toContain(iconUrl);
    }
  });
});
