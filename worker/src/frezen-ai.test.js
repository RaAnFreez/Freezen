import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import {
  buildPixelPrompt,
  isFrezenAiConfigured,
  normalizeGenerationInput,
} from "./frezen-ai.js";

describe("Frezen Pixel Lab configuration", () => {
  it("stays disabled unless the feature flag and Workers AI binding are available", () => {
    expect(isFrezenAiConfigured({
      FREZEN_AI_ENABLED: "false",
      AI: { run: async () => ({ image: "aGVsbG8=" }) },
    })).toBe(false);
    expect(isFrezenAiConfigured({ FREZEN_AI_ENABLED: "true" })).toBe(false);
  });

  it("uses the native Cloudflare Workers AI binding when enabled", () => {
    expect(isFrezenAiConfigured({
      FREZEN_AI_ENABLED: "true",
      AI: { run: async () => ({ image: "aGVsbG8=" }) },
    })).toBe(true);
  });
});

describe("Pixel asset input validation", () => {
  it("accepts a valid character asset request", () => {
    const result = normalizeGenerationInput({
      prompt: "a small farmer with a straw hat",
      category: "character",
      style: "cozy-farm",
      pixelSize: 32,
      background: "solid",
      steps: 4,
    });
    expect(result.error).toBeUndefined();
    expect(result.input).toMatchObject({
      prompt: "a small farmer with a straw hat",
      category: "character",
      style: "cozy-farm",
      pixelSize: 32,
      background: "solid",
      steps: 4,
      seed: null,
    });
  });

  it("accepts all supported asset categories and pixel sizes", () => {
    const categories = [
      "character", "creature", "prop", "item", "nature",
      "crop", "tileset", "environment", "ui", "effect",
    ];
    for (const category of categories) {
      const result = normalizeGenerationInput({
        prompt: "simple original game asset",
        category,
        pixelSize: 128,
      });
      expect(result.error).toBeUndefined();
    }
    for (const pixelSize of [16, 24, 32, 48, 64, 96, 128]) {
      const result = normalizeGenerationInput({
        prompt: "simple original game asset",
        category: "prop",
        pixelSize,
      });
      expect(result.error).toBeUndefined();
    }
  });

  it("supports distinct crop growth stages and rejects stage values on other categories", () => {
    const stages = ["seed", "sprout", "young", "mature", "flowering", "fruiting", "harvest"];
    for (const cropStage of stages) {
      const result = normalizeGenerationInput({
        prompt: "a small strawberry plant",
        category: "crop",
        pixelSize: 32,
        cropStage,
      });
      expect(result.error).toBeUndefined();
      expect(result.input.cropStage).toBe(cropStage);
    }
    expect(normalizeGenerationInput({
      prompt: "strawberry plant",
      category: "crop",
      pixelSize: 32,
      cropStage: "unknown",
    }).error).toBe("INVALID_CROP_STAGE");
    expect(normalizeGenerationInput({
      prompt: "small tree",
      category: "nature",
      pixelSize: 32,
      cropStage: "mature",
    }).error).toBe("INVALID_CROP_STAGE");
    expect(normalizeGenerationInput({
      prompt: "wheat plant",
      category: "crop",
      pixelSize: 32,
    }).input.cropStage).toBe("mature");
  });

  it("rejects empty prompts, malformed payloads, and oversized text", () => {
    expect(normalizeGenerationInput(null).error).toBe("INVALID_BODY");
    expect(normalizeGenerationInput({ prompt: " ", category: "item", pixelSize: 32 }).error).toBe("PROMPT_REQUIRED");
    expect(normalizeGenerationInput({ prompt: "x".repeat(551), category: "item", pixelSize: 32 }).error).toBe("PROMPT_TOO_LONG");
    expect(normalizeGenerationInput({ prompt: "asset", category: "item", pixelSize: 32, avoid: "x".repeat(101) }).error).toBe("AVOID_TOO_LONG");
  });

  it("rejects unknown categories, styles, sizes, steps, and invalid seeds", () => {
    const base = { prompt: "asset", category: "item", pixelSize: 32 };
    expect(normalizeGenerationInput({ ...base, category: "unknown" }).error).toBe("INVALID_CATEGORY");
    expect(normalizeGenerationInput({ ...base, style: "unknown" }).error).toBe("INVALID_STYLE");
    expect(normalizeGenerationInput({ ...base, pixelSize: 20 }).error).toBe("INVALID_PIXEL_SIZE");
    expect(normalizeGenerationInput({ ...base, pixelSize: "32" }).error).toBe("INVALID_PIXEL_SIZE");
    expect(normalizeGenerationInput({ ...base, background: "unknown" }).error).toBe("INVALID_BACKGROUND");
    expect(normalizeGenerationInput({ ...base, steps: "8" }).error).toBe("INVALID_STEPS");
    expect(normalizeGenerationInput({ ...base, seed: "123" }).error).toBe("INVALID_SEED");
    expect(normalizeGenerationInput({ ...base, steps: 12 }).error).toBe("INVALID_STEPS");
    expect(normalizeGenerationInput({ ...base, seed: -1 }).error).toBe("INVALID_SEED");
    expect(normalizeGenerationInput({ ...base, seed: 2147483648 }).error).toBe("INVALID_SEED");
  });

  it("normalizes background and optional repeatable seed", () => {
    const result = normalizeGenerationInput({
      prompt: "oak tree",
      category: "nature",
      pixelSize: 64,
      background: "transparent-key",
      seed: 12345,
      steps: 8,
    });
    expect(result.error).toBeUndefined();
    expect(result.input).toMatchObject({
      pixelSize: 64,
      background: "transparent-key",
      seed: 12345,
      steps: 8,
    });
  });
});

describe("Pixel prompt construction", () => {
  it("adds pixel-art constraints and category-specific direction", () => {
    const result = normalizeGenerationInput({
      prompt: "red apple tree",
      category: "nature",
      style: "cozy-farm",
      pixelSize: 32,
      background: "solid",
    });
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("2D video game pixel-art asset");
    expect(prompt).toContain("square pixels");
    expect(prompt).toContain("No anti-aliasing");
    expect(prompt).toContain("natural game asset");
    expect(prompt).toContain("32 by 32 pixels");
    expect(prompt).toContain("No text, labels, watermark");
  });

  it("keeps the largest assembled prompt below the FLUX text limit", () => {
    const result = normalizeGenerationInput({
      prompt: "x".repeat(550),
      avoid: "y".repeat(100),
      category: "crop",
      cropStage: "harvest",
      style: "fantasy",
      pixelSize: 128,
      background: "transparent-key",
      steps: 8,
    });
    expect(result.error).toBeUndefined();
    expect(buildPixelPrompt(result.input).length).toBeLessThanOrEqual(2048);
  });

  it("adds the selected crop stage to crop generation prompts", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry plant",
      category: "crop",
      cropStage: "fruiting",
      pixelSize: 32,
    });
    expect(buildPixelPrompt(result.input)).toContain("Crop growth stage: a fruiting plant with visible ripe produce attached");
    expect(buildPixelPrompt(result.input)).toContain("Generate only this selected growth stage");
  });

  it("adds the magenta key background only when requested", () => {
    const result = normalizeGenerationInput({
      prompt: "small flower",
      category: "nature",
      pixelSize: 32,
      background: "transparent-key",
    });
    expect(buildPixelPrompt(result.input)).toContain("#FF00FF");
  });
});

describe("Frezen Pixel Lab UI", () => {
  it("keeps the generator script syntactically valid", () => {
    const html = readFileSync(new URL("../public/ai.html", import.meta.url), "utf8");
    const start = html.indexOf("<script>");
    const end = html.indexOf("</script>", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const source = html.slice(start + 8, end);
    expect(() => new Script(source)).not.toThrow();
    expect(html).toContain('id="generateForm"');
    expect(html).toContain('id="pixelSize"');
    expect(html).toContain('id="cropStage"');
    expect(html).toContain('id="libraryGrid"');
    expect(html).toContain("/api/v1/ai/generate");
    expect(html).not.toContain('id="chatHistory"');
  });
});
