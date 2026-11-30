import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import {
  buildPixelPrompt,
  createWorkersAiMultipart,
  isFrezenAiConfigured,
  normalizeGenerationInput,
} from "./frezen-ai.js";

const PNG_SIGNATURE_DATA_URL = "data:image/png;base64,iVBORw0KGgo=";

describe("Frezen Pixel Lab configuration", () => {
  it("stays disabled unless the feature flag and Workers AI binding are available", () => {
    expect(isFrezenAiConfigured({
      FREZEN_AI_ENABLED: "false",
      AI: { run: async () => ({ image: "aGVsbG8=" }) },
    })).toBe(false);
    expect(isFrezenAiConfigured({ FREZEN_AI_ENABLED: "true" })).toBe(false);
  });

  it("uses the native Workers AI binding when enabled", () => {
    expect(isFrezenAiConfigured({
      FREZEN_AI_ENABLED: "true",
      AI: { run: async () => ({ image: "aGVsbG8=" }) },
    })).toBe(true);
  });
});

describe("Pixel asset input validation", () => {
  it("accepts a valid character request with dark background and a black outline", () => {
    const result = normalizeGenerationInput({
      prompt: "a small farmer with a straw hat",
      category: "character",
      style: "cozy-farm",
      pixelSize: 32,
      background: "dark",
      outline: true,
    });
    expect(result.error).toBeUndefined();
    expect(result.input).toMatchObject({
      category: "character",
      pixelSize: 32,
      background: "dark",
      outline: true,
      seed: null,
      cropStage: null,
      referenceImage: null,
    });
  });

  it("accepts every supported category, pixel size, and background", () => {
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
      expect(normalizeGenerationInput({
        prompt: "simple game sprite",
        category: "prop",
        pixelSize,
      }).error).toBeUndefined();
    }
    for (const background of ["dark", "solid", "transparent-key"]) {
      expect(normalizeGenerationInput({
        prompt: "small oak tree",
        category: "nature",
        pixelSize: 32,
        background,
      }).error).toBeUndefined();
    }
  });

  it("accepts all seven crop stages and defaults to mature", () => {
    const stages = ["seed", "sprout", "young", "mature", "flowering", "fruiting", "harvest"];
    for (const cropStage of stages) {
      const result = normalizeGenerationInput({
        prompt: "strawberry",
        category: "crop",
        pixelSize: 32,
        cropStage,
      });
      expect(result.error).toBeUndefined();
      expect(result.input.cropStage).toBe(cropStage);
    }
    expect(normalizeGenerationInput({
      prompt: "wheat",
      category: "crop",
      pixelSize: 32,
    }).input.cropStage).toBe("mature");
  });

  it("rejects invalid categories, crop stages, sizes, backgrounds, outline flags, seeds, and references", () => {
    const base = { prompt: "asset", category: "item", pixelSize: 32 };
    expect(normalizeGenerationInput(null).error).toBe("INVALID_BODY");
    expect(normalizeGenerationInput({ ...base, category: "unknown" }).error).toBe("INVALID_CATEGORY");
    expect(normalizeGenerationInput({ ...base, cropStage: "seed" }).error).toBe("INVALID_CROP_STAGE");
    expect(normalizeGenerationInput({ ...base, category: "crop", cropStage: "unknown" }).error).toBe("INVALID_CROP_STAGE");
    expect(normalizeGenerationInput({ ...base, pixelSize: 20 }).error).toBe("INVALID_PIXEL_SIZE");
    expect(normalizeGenerationInput({ ...base, pixelSize: "32" }).error).toBe("INVALID_PIXEL_SIZE");
    expect(normalizeGenerationInput({ ...base, background: "unknown" }).error).toBe("INVALID_BACKGROUND");
    expect(normalizeGenerationInput({ ...base, outline: "yes" }).error).toBe("INVALID_OUTLINE");
    expect(normalizeGenerationInput({ ...base, seed: -1 }).error).toBe("INVALID_SEED");
    expect(normalizeGenerationInput({ ...base, seed: "123" }).error).toBe("INVALID_SEED");
    expect(normalizeGenerationInput({ ...base, referenceImage: "https://example.test/ref.png" }).error).toBe("INVALID_REFERENCE_IMAGE");
  });

  it("rejects oversized user text", () => {
    expect(normalizeGenerationInput({
      prompt: "x".repeat(551),
      category: "item",
      pixelSize: 32,
    }).error).toBe("PROMPT_TOO_LONG");
    expect(normalizeGenerationInput({
      prompt: "asset",
      category: "item",
      pixelSize: 32,
      avoid: "x".repeat(101),
    }).error).toBe("AVOID_TOO_LONG");
  });

  it("accepts a PNG image reference for the next crop stage", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "sprout",
      pixelSize: 32,
      referenceImage: PNG_SIGNATURE_DATA_URL,
    });
    expect(result.error).toBeUndefined();
    expect(result.input.referenceImage).toBe(PNG_SIGNATURE_DATA_URL);
  });
});

describe("Pixel prompt construction", () => {
  it("locks the seed stage and explicitly forbids later growth", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "seed",
      pixelSize: 32,
    });
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("STRICT STAGE LOCK [SEED]");
    expect(prompt).toContain("one small brown seed, not germinated");
    expect(prompt).toContain("no roots, sprout, stem, leaves, buds, flowers, or fruit");
  });

  it("locks the fruiting stage to a few attached developing fruits", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "fruiting",
      pixelSize: 32,
    });
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("one plant with two or three small developing fruits attached");
    expect(prompt).toContain("no detached fruits");
  });

  it("adds a same-crop reference instruction when an earlier stage is supplied", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "sprout",
      pixelSize: 32,
      referenceImage: PNG_SIGNATURE_DATA_URL,
    });
    expect(buildPixelPrompt(result.input)).toContain("Reference image 0 defines the same crop identity");
    expect(buildPixelPrompt(result.input)).toContain("stage rules override reference details");
  });

  it("keeps the largest assembled prompt within the 2048-character model budget", () => {
    const result = normalizeGenerationInput({
      prompt: "x".repeat(550),
      avoid: "y".repeat(100),
      category: "crop",
      cropStage: "harvest",
      style: "handcrafted",
      pixelSize: 128,
      background: "dark",
      referenceImage: PNG_SIGNATURE_DATA_URL,
    });
    expect(result.error).toBeUndefined();
    expect(buildPixelPrompt(result.input).length).toBeLessThanOrEqual(2048);
  });
});

describe("FLUX.2 multipart contract", () => {
  it("sends a square 512px image request with no unsupported steps field", async () => {
    const input = normalizeGenerationInput({
      prompt: "a small tree",
      category: "nature",
      pixelSize: 32,
      background: "dark",
      outline: true,
    }).input;
    const multipart = createWorkersAiMultipart(input, "pixel tree");
    const form = await new Response(multipart.body, {
      headers: { "content-type": multipart.contentType },
    }).formData();
    expect(form.get("prompt")).toBe("pixel tree");
    expect(form.get("width")).toBe("512");
    expect(form.get("height")).toBe("512");
    expect(form.get("guidance")).toBe("4.5");
    expect(form.has("steps")).toBe(false);
    expect(form.has("input_image_0")).toBe(false);
  });

  it("attaches the previous crop as input_image_0", async () => {
    const input = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "sprout",
      pixelSize: 32,
      referenceImage: PNG_SIGNATURE_DATA_URL,
    }).input;
    const multipart = createWorkersAiMultipart(input, "stage change");
    const form = await new Response(multipart.body, {
      headers: { "content-type": multipart.contentType },
    }).formData();
    const file = form.get("input_image_0");
    expect(file.name).toBe("pixel-reference.png");
    expect(file.type).toBe("image/png");
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect(Array.from(bytes.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it("rejects a reference that is not a PNG with a valid signature", () => {
    const input = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "young",
      pixelSize: 32,
      referenceImage: "data:image/png;base64,aGVsbG8=",
    }).input;
    expect(() => createWorkersAiMultipart(input, "stage change")).toThrow("not a valid PNG");
  });
});

describe("Frezen Pixel Lab UI", () => {
  it("keeps the generator script syntactically valid and exposes quality controls", () => {
    const html = readFileSync(new URL("../public/ai.html", import.meta.url), "utf8");
    const start = html.indexOf("<script>");
    const end = html.indexOf("</script>", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const source = html.slice(start + 8, end);
    expect(() => new Script(source)).not.toThrow();
    expect(html).toContain('id="generateForm"');
    expect(html).toContain('id="cropStage"');
    expect(html).toContain('id="keepCropReference"');
    expect(html).toContain('id="blackOutline"');
    expect(html).toContain('id="background"');
    expect(html).toContain("FLUX.2 KLEIN 9B");
    expect(html).toContain("/api/v1/ai/generate");
    expect(html).not.toContain('id="chatHistory"');
    expect(html).not.toContain('id="steps"');
  });
});
