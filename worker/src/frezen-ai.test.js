import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import {
  buildPixelPrompt,
  buildPuterClientRequest,
  buildFalImageRequest,
  createWorkersAiMultipart,
  estimateFalCostUsd,
  getDefaultAiProvider,
  getOutputDimensions,
  isFalAiConfigured,
  isFrezenAiConfigured,
  isWorkersAiQuotaExceeded,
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

  it("keeps fal.ai disabled until the feature flag, guardian approval, and secret are present", () => {
    expect(isFalAiConfigured({ FAL_AI_ENABLED: "true" })).toBe(false);
    expect(isFalAiConfigured({ FAL_AI_ENABLED: "false", FAL_KEY: "secret" })).toBe(false);
    expect(isFalAiConfigured({ FAL_AI_ENABLED: "true", FAL_KEY: "secret" })).toBe(false);
    expect(isFalAiConfigured({
      FAL_AI_ENABLED: "true",
      FAL_AI_PAID_USAGE_APPROVED: "true",
      FAL_KEY: "secret",
    })).toBe(true);
  });

  it("keeps Workers AI as the default whenever it is configured to avoid surprise paid requests", () => {
    expect(getDefaultAiProvider(true, true)).toBe("workers");
    expect(getDefaultAiProvider(true, false)).toBe("workers");
    expect(getDefaultAiProvider(false, true)).toBe("fal");
    expect(getDefaultAiProvider(false, false)).toBe("workers");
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
      primaryPaletteColor: null,
      secondaryPaletteColor: null,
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
    expect(normalizeGenerationInput({ ...base, category: "crop", primaryPaletteColor: "green" }).error).toBe("INVALID_PRIMARY_PALETTE_COLOR");
    expect(normalizeGenerationInput({ ...base, category: "nature", secondaryPaletteColor: "red" }).error).toBe("INVALID_SECONDARY_PALETTE_COLOR");
    expect(normalizeGenerationInput({ ...base, sheetMode: "unknown" }).error).toBe("INVALID_SHEET_MODE");
    expect(normalizeGenerationInput({ ...base, sheetMode: "crop-growth" }).error).toBe("INVALID_SHEET_MODE");
    expect(normalizeGenerationInput({ ...base, sheetMode: "animation", frameCount: 5 }).error).toBe("INVALID_FRAME_COUNT");
    expect(normalizeGenerationInput({ ...base, frameCount: 4 }).error).toBe("INVALID_FRAME_COUNT");
    expect(normalizeGenerationInput({ ...base, category: "crop", sheetMode: "crop-growth", cropStage: "seed" }).error).toBe("INVALID_CROP_STAGE");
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

  it("locks the fruiting stage to attached fruit with natural crop colors", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "fruiting",
      pixelSize: 32,
      secondaryPaletteColor: "#e6a23c",
    });
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("two or three small developing fruits in natural crop-specific colors");
    expect(prompt).toContain("darker earthy olive-brown stem");
    expect(prompt).toContain("CROP COLORS:");
    expect(prompt).toContain("fruit/vegetables use #e6a23c");
    expect(prompt).toContain("2–5 close natural shade variations");
    expect(prompt).toContain("Produce must contrast with foliage");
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
    expect(buildPixelPrompt(result.input)).toContain("Reference image 0 defines the subject identity and silhouette");
    expect(buildPixelPrompt(result.input)).toContain("Preserve key shapes and proportions");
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


describe("reference-led sprite sheet contracts", () => {
  it("keeps natural coordinated colors for general assets without custom palette fields", () => {
    const categories = [
      "character", "creature", "prop", "item", "nature",
      "crop", "tileset", "environment", "ui", "effect",
    ];
    for (const category of categories) {
      const referenceInput = normalizeGenerationInput({
        prompt: "small game asset",
        category,
        pixelSize: 32,
        referenceImage: PNG_SIGNATURE_DATA_URL,
      });
      expect(referenceInput.error).toBeUndefined();
      expect(referenceInput.input.referenceImage).toBe(PNG_SIGNATURE_DATA_URL);
    }
    const result = normalizeGenerationInput({
      prompt: "small game character",
      category: "character",
      pixelSize: 32,
      referenceImage: PNG_SIGNATURE_DATA_URL,
    });
    expect(result.error).toBeUndefined();
    expect(result.input.primaryPaletteColor).toBeNull();
    expect(result.input.secondaryPaletteColor).toBeNull();
    expect(result.input.referenceImage).toBe(PNG_SIGNATURE_DATA_URL);
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("NATURAL PALETTE:");
    expect(prompt).toContain("2–5 closely related shades");
    expect(prompt).toContain("avoid monochrome, single-hue recoloring");
  });

  it("assigns separate custom palettes to crop leaves/produce and tree bark/leaves", () => {
    const crop = normalizeGenerationInput({ prompt: "tomato", category: "crop", pixelSize: 32 });
    const tree = normalizeGenerationInput({ prompt: "oak tree", category: "nature", pixelSize: 32 });
    expect(crop.input.primaryPaletteColor).toBe("#6b9f55");
    expect(crop.input.secondaryPaletteColor).toBe("#d95745");
    expect(tree.input.primaryPaletteColor).toBe("#8b5a35");
    expect(tree.input.secondaryPaletteColor).toBe("#6b9f55");
    const treePrompt = buildPixelPrompt(tree.input);
    expect(treePrompt).toContain("NATURE/TREE COLORS:");
    expect(treePrompt).toContain("bark and trunk use #8b5a35");
    expect(treePrompt).toContain("leaves use #6b9f55");
  });

  it("builds a horizontal animation strip with exact frame count", () => {
    const result = normalizeGenerationInput({
      prompt: "small farmer idle cycle",
      category: "character",
      pixelSize: 32,
      sheetMode: "animation",
      frameCount: 6,
    });
    expect(result.error).toBeUndefined();
    expect(getOutputDimensions(result.input)).toEqual({
      width: 1536, height: 1024, frameCount: 6, columns: 3, rows: 2, cellSize: 512,
    });
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("3 columns by 2 rows");
    expect(prompt).toContain("left-to-right, top-to-bottom");
    expect(prompt).toContain("same exact asset");
  });

  it("keeps four-frame animation output in a square model canvas", () => {
    const input = normalizeGenerationInput({
      prompt: "farmer idle cycle",
      category: "character",
      pixelSize: 32,
      sheetMode: "animation",
      frameCount: 4,
    }).input;
    expect(getOutputDimensions(input)).toEqual({
      width: 1024, height: 1024, frameCount: 4, columns: 2, rows: 2, cellSize: 512,
    });
  });

  it("builds all seven crop stages from one horizontal sheet", () => {
    const result = normalizeGenerationInput({
      prompt: "strawberry plant",
      category: "crop",
      pixelSize: 32,
      sheetMode: "crop-growth",
    });
    expect(result.error).toBeUndefined();
    expect(result.input.cropStage).toBeNull();
    expect(getOutputDimensions(result.input)).toEqual({
      width: 1024, height: 512, frameCount: 7, columns: 4, rows: 2, cellSize: 256,
    });
    const prompt = buildPixelPrompt(result.input);
    expect(prompt).toContain("4 columns x 2 rows of equal square cells");
    expect(prompt).toContain("Row 1: seed, sprout, young plant, mature plant");
    expect(prompt).toContain("Row 2: flowering plant, fruiting plant, harvest-ready plant, blank");
    expect(prompt).toContain("crop species named by the user");
    expect(prompt).toContain("Custom leaf color is for foliage");
    expect(prompt).toContain("fruit/vegetables use #d95745 in fruiting and harvest cells");
    expect(prompt).toContain("visibly ripe species-specific produce");
    expect(prompt).toContain("darker muted earthy olive-brown mature stems");
  });

  it("keeps generated sheet dimensions inside Workers AI bounds", () => {
    const inputs = [
      normalizeGenerationInput({
        prompt: "corn",
        category: "crop",
        pixelSize: 32,
        sheetMode: "crop-growth",
      }).input,
      normalizeGenerationInput({
        prompt: "farmer walk cycle",
        category: "character",
        pixelSize: 32,
        sheetMode: "animation",
        frameCount: 4,
      }).input,
      normalizeGenerationInput({
        prompt: "farmer walk cycle",
        category: "character",
        pixelSize: 32,
        sheetMode: "animation",
        frameCount: 6,
      }).input,
    ];
    for (const input of inputs) {
      const dimensions = getOutputDimensions(input);
      expect(dimensions.width).toBeGreaterThanOrEqual(256);
      expect(dimensions.height).toBeGreaterThanOrEqual(256);
      expect(dimensions.width).toBeLessThanOrEqual(1920);
      expect(dimensions.height).toBeLessThanOrEqual(1920);
      expect(dimensions.width % 16).toBe(0);
      expect(dimensions.height % 16).toBe(0);
      expect(dimensions.columns * dimensions.rows).toBeGreaterThanOrEqual(dimensions.frameCount);
    }
  });

  it("defaults to one static image with no custom palette for general assets", () => {
    const input = normalizeGenerationInput({
      prompt: "simple stone",
      category: "prop",
      pixelSize: 32,
    }).input;
    expect(input.sheetMode).toBe("static");
    expect(input.primaryPaletteColor).toBeNull();
    expect(input.secondaryPaletteColor).toBeNull();
    expect(getOutputDimensions(input)).toEqual({
      width: 512, height: 512, frameCount: 1, columns: 1, rows: 1, cellSize: 512,
    });
  });

  it("keeps the longest seven-stage crop sheet prompt within 2048 characters", () => {
    const result = normalizeGenerationInput({
      prompt: "x".repeat(550),
      avoid: "y".repeat(100),
      category: "crop",
      pixelSize: 128,
      background: "dark",
      sheetMode: "crop-growth",
      referenceImage: PNG_SIGNATURE_DATA_URL,
    });
    expect(result.error).toBeUndefined();
    expect(buildPixelPrompt(result.input).length).toBeLessThanOrEqual(2048);
  });
});

describe("fal.ai FLUX.3 Klein adapter contract", () => {
  it("selects text-to-image and preserves custom sheet dimensions", () => {
    const input = normalizeGenerationInput({
      prompt: "corn seed",
      category: "crop",
      pixelSize: 32,
      sheetMode: "crop-growth",
    }).input;
    const request = buildFalImageRequest(input, "seven crop growth stages");
    expect(request.endpoint).toBe("blackforestlabs/flux-3/klein/text-to-image");
    expect(request.body).toMatchObject({
      prompt: "seven crop growth stages",
      image_size: { width: 1024, height: 512 },
      output_format: "png",
      sync_mode: true,
      enable_prompt_expansion: false,
      num_images: 1,
    });
    expect(request.body.image_urls).toBeUndefined();
  });

  it("uses the edit endpoint for a PNG data URI reference", () => {
    const input = normalizeGenerationInput({
      prompt: "strawberry",
      category: "crop",
      cropStage: "sprout",
      pixelSize: 32,
      referenceImage: PNG_SIGNATURE_DATA_URL,
      seed: 123,
    }).input;
    const request = buildFalImageRequest(input, "keep the same crop");
    expect(request.endpoint).toBe("blackforestlabs/flux-3/klein/edit-image");
    expect(request.body.image_urls).toEqual([PNG_SIGNATURE_DATA_URL]);
    expect(request.body.seed).toBe(123);
    expect(request.body.image_size).toEqual({ width: 512, height: 512 });
  });

  it("estimates cost by output-size tier and recognizes the Workers AI neuron quota error", () => {
    const staticInput = normalizeGenerationInput({ prompt: "rock", category: "prop", pixelSize: 32 }).input;
    const cropInput = normalizeGenerationInput({ prompt: "corn", category: "crop", pixelSize: 32, sheetMode: "crop-growth" }).input;
    const sixFrameInput = normalizeGenerationInput({ prompt: "walk", category: "character", pixelSize: 32, sheetMode: "animation", frameCount: 6 }).input;
    expect(estimateFalCostUsd(staticInput)).toBe(0.008);
    expect(estimateFalCostUsd(cropInput)).toBe(0.009);
    expect(estimateFalCostUsd(sixFrameInput)).toBe(0.011);
    expect(isWorkersAiQuotaExceeded(new Error("4006: you have used up your daily free allocation of 10,000 neurons"))).toBe(true);
    expect(isWorkersAiQuotaExceeded(new Error("invalid image response"))).toBe(false);
  });
});

describe("Puter.js client generation adapter", () => {
  it("returns the validated shared pixel prompt and static image metadata", () => {
    const input = normalizeGenerationInput({
      prompt: "small red mushroom",
      category: "nature",
      style: "handcrafted",
      pixelSize: 32,
      background: "solid",
    }).input;
    const request = buildPuterClientRequest(input);
    expect(request).toMatchObject({
      status: "client_required",
      provider: "puter",
      frame_count: 1,
      sheet_columns: 1,
      sheet_rows: 1,
      reference_used: false,
    });
    expect(request.prompt).toContain("Asset: small red mushroom");
    expect(request.prompt).toContain("One centered sprite on a square 512x512 canvas.");
  });

  it("preserves crop-growth grid metadata and reference usage", () => {
    const input = normalizeGenerationInput({
      prompt: "tomato",
      category: "crop",
      pixelSize: 32,
      sheetMode: "crop-growth",
      referenceImage: PNG_SIGNATURE_DATA_URL,
    }).input;
    const request = buildPuterClientRequest(input);
    expect(request).toMatchObject({
      frame_count: 7,
      sheet_columns: 4,
      sheet_rows: 2,
      reference_used: true,
    });
    expect(request.prompt).toContain("CROP GRID: 4 columns x 2 rows");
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
  it("sets dimensions for animation and crop growth multipart requests", async () => {
    const animation = normalizeGenerationInput({
      prompt: "farmer walk cycle",
      category: "character",
      pixelSize: 32,
      sheetMode: "animation",
      frameCount: 4,
    }).input;
    const animationMultipart = createWorkersAiMultipart(animation, "walk cycle");
    const animationForm = await new Response(animationMultipart.body, {
      headers: { "content-type": animationMultipart.contentType },
    }).formData();
    expect(animationForm.get("width")).toBe("1024");
    expect(animationForm.get("height")).toBe("1024");

    const crop = normalizeGenerationInput({
      prompt: "tomato",
      category: "crop",
      pixelSize: 32,
      sheetMode: "crop-growth",
    }).input;
    const cropMultipart = createWorkersAiMultipart(crop, "growth stages");
    const cropForm = await new Response(cropMultipart.body, {
      headers: { "content-type": cropMultipart.contentType },
    }).formData();
    expect(cropForm.get("width")).toBe("1024");
    expect(cropForm.get("height")).toBe("512");
  });

});

describe("Frezen Pixel Lab UI", () => {
  function loadFrameGeometryHelper() {
    const html = readFileSync(new URL("../public/ai.html", import.meta.url), "utf8");
    const helperStart = html.indexOf("      function getSpriteFrameGeometry(");
    const helperEnd = html.indexOf("\\n      function imageToPixelStripPng(", helperStart);
    expect(helperStart).toBeGreaterThanOrEqual(0);
    expect(helperEnd).toBeGreaterThan(helperStart);
    const helperSource = html.slice(helperStart + 6, helperEnd).trim();
    return new Script("(" + helperSource + ")").runInNewContext();
  }

  it("splits fractional-width grid cells without gaps and fits portrait cells without distortion", () => {
    const getGeometry = loadFrameGeometryHelper();
    const left = getGeometry(1024, 1024, 0, 0, 3, 2, 512);
    const middle = getGeometry(1024, 1024, 1, 0, 3, 2, 512);
    const right = getGeometry(1024, 1024, 2, 0, 3, 2, 512);
    expect(left.sourceWidth + middle.sourceWidth + right.sourceWidth).toBe(1024);
    expect(left.sourceX).toBe(0);
    expect(middle.sourceX).toBe(left.sourceWidth);
    expect(right.sourceX).toBe(left.sourceWidth + middle.sourceWidth);
    expect(left.sourceHeight).toBe(512);
    expect(left.width / left.height).toBeCloseTo(left.sourceWidth / left.sourceHeight, 8);
    expect(left.x).toBeGreaterThan(0);
    expect(left.y).toBe(0);
    expect(left.width).toBeLessThan(512);
    expect(left.height).toBe(512);
  });

  it("fits a non-square crop growth cell inside a square output while keeping its full bounds", () => {
    const getGeometry = loadFrameGeometryHelper();
    const geometry = getGeometry(1024, 1024, 0, 0, 4, 2, 256);
    expect(geometry.sourceWidth).toBe(256);
    expect(geometry.sourceHeight).toBe(512);
    expect(geometry.sourceX).toBe(0);
    expect(geometry.sourceY).toBe(0);
    expect(geometry.width).toBe(128);
    expect(geometry.height).toBe(256);
    expect(geometry.x).toBe(64);
    expect(geometry.y).toBe(0);
  });

  it("rejects invalid grid coordinates and source cells that are too small", () => {
    const getGeometry = loadFrameGeometryHelper();
    expect(() => getGeometry(0, 512, 0, 0, 2, 2, 256)).toThrow();
    expect(() => getGeometry(512, 512, 2, 0, 2, 2, 256)).toThrow();
    expect(() => getGeometry(16, 16, 0, 0, 4, 4, 256)).toThrow();
  });

  function loadPaletteHelper() {
    const html = readFileSync(new URL("../public/ai.html", import.meta.url), "utf8");
    const helperStart = html.indexOf("      function applyCustomPalette(");
    const helperEnd = html.indexOf("\n      function imageToPixelPng(", helperStart);
    expect(helperStart).toBeGreaterThanOrEqual(0);
    expect(helperEnd).toBeGreaterThan(helperStart);
    const helperSource = html.slice(helperStart + 6, helperEnd).trim();
    return { html, applyCustomPalette: new Script("(" + helperSource + ")").runInNewContext() };
  }

  it("recolors crop foliage while preserving unripe produce, flowers, stems, and transparency", () => {
    const { applyCustomPalette } = loadPaletteHelper();
    const data = new Uint8ClampedArray([
      35, 142, 48, 255,
      52, 174, 62, 255,
      218, 42, 52, 255,
      236, 185, 38, 255,
      112, 72, 39, 255,
      0, 0, 0, 0,
    ]);
    const originalUnripeProduce = Array.from(data.slice(8, 12));
    const flower = Array.from(data.slice(12, 16));
    const stem = Array.from(data.slice(16, 20));
    applyCustomPalette({ data }, "crop", "#6b9f55", "#d95745", false);
    expect(Array.from(data.slice(0, 4))).not.toEqual([35, 142, 48, 255]);
    expect(Array.from(data.slice(0, 4))).not.toEqual(Array.from(data.slice(4, 8)));
    expect(Array.from(data.slice(8, 12))).toEqual(originalUnripeProduce);
    expect(Array.from(data.slice(12, 16))).toEqual(flower);
    expect(Array.from(data.slice(16, 20))).toEqual(stem);
    expect(Array.from(data.slice(20, 24))).toEqual([0, 0, 0, 0]);
  });

  it("uses the produce color for ripe crop pixels while preserving earthy stems and neutral details", () => {
    const { applyCustomPalette } = loadPaletteHelper();
    const data = new Uint8ClampedArray([
      35, 142, 48, 255,
      218, 42, 52, 255,
      236, 185, 38, 255,
      112, 72, 39, 255,
      235, 235, 235, 255,
    ]);
    const originalStem = Array.from(data.slice(12, 16));
    const originalNeutral = Array.from(data.slice(16, 20));
    applyCustomPalette({ data }, "crop", "#6b9f55", "#d95745", true);
    expect(Array.from(data.slice(0, 4))).not.toEqual([35, 142, 48, 255]);
    expect(Array.from(data.slice(4, 8))).not.toEqual([218, 42, 52, 255]);
    expect(Array.from(data.slice(8, 12))).not.toEqual([236, 185, 38, 255]);
    expect(Array.from(data.slice(12, 16))).toEqual(originalStem);
    expect(Array.from(data.slice(16, 20))).toEqual(originalNeutral);
  });

  it("applies separate trunk and leaf colors to tree pixels but leaves flowers untouched", () => {
    const { applyCustomPalette } = loadPaletteHelper();
    const data = new Uint8ClampedArray([
      112, 72, 39, 255,
      145, 91, 48, 255,
      35, 142, 48, 255,
      52, 174, 62, 255,
      210, 70, 105, 255,
      145, 140, 132, 255,
    ]);
    const flower = Array.from(data.slice(16, 20));
    const stone = Array.from(data.slice(20, 24));
    applyCustomPalette({ data }, "nature", "#8b5a35", "#6b9f55", true);
    expect(Array.from(data.slice(0, 4))).not.toEqual([112, 72, 39, 255]);
    expect(Array.from(data.slice(8, 12))).not.toEqual([35, 142, 48, 255]);
    expect(Array.from(data.slice(8, 12))).not.toEqual(Array.from(data.slice(12, 16)));
    expect(Array.from(data.slice(16, 20))).toEqual(flower);
    expect(Array.from(data.slice(20, 24))).toEqual(stone);
  });

  it("does not recolor general asset categories", () => {
    const { applyCustomPalette } = loadPaletteHelper();
    const data = new Uint8ClampedArray([35, 142, 48, 255, 112, 72, 39, 255]);
    const original = Array.from(data);
    applyCustomPalette({ data }, "character", "#8b5a35", "#6b9f55", true);
    expect(Array.from(data)).toEqual(original);
  });

  it("keeps the generator script valid and shows custom colors only for crop and nature", () => {
    const { html } = loadPaletteHelper();
    const start = html.indexOf("<script>");
    const end = html.indexOf("</script>", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const source = html.slice(start + 8, end);
    expect(() => new Script(source)).not.toThrow();
    expect(html).toContain('id="cropLeafColorOption"');
    expect(html).toContain('id="cropLeafColor"');
    expect(html).toContain('id="cropFruitColorOption"');
    expect(html).toContain('id="cropFruitColor"');
    expect(html).toContain('id="treeBarkColorOption"');
    expect(html).toContain('id="treeBarkColor"');
    expect(html).toContain('id="treeLeafColorOption"');
    expect(html).toContain('id="treeLeafColor"');
    expect(html).toContain('id="generateForm"');
    expect(html).toContain('id="cropStage"');
    expect(html).toContain('id="keepCropReference"');
    expect(html).toContain('id="blackOutline"');
    expect(html).toContain('id="background"');
    expect(html).toContain('id="sheetMode"');
    expect(html).toContain('id="frameCount"');
    expect(html).toContain('id="referenceImageFile"');
    expect(html).toContain('option value="puter"');
    expect(html).not.toContain("Single hue palette");
    expect(html).not.toContain("applyMonochromePalette");
    expect(html).toContain("applyCustomPalette");
    expect(html).toContain('id="aiProvider"');
    expect(html).toContain('id="paidUsageConsent"');
    expect(html).toContain('id="puterUsageConsent"');
    expect(html).toContain("function loadPuterSdk");
    expect(html).toContain("function waitForFalJob");
    expect(html).toContain("providerSelect.disabled = state.busy");
    expect(html).toContain("10.000 Neurons/hari");
    expect(html).toContain("orang tua/wali");
    expect(html).toContain("function imageToPixelStripPng");
    expect(html).toContain("frameColumns");
    expect(html).toContain("frameRows");
    expect(html).toContain("Request ID:");
    expect(html).not.toContain("Coba prompt yang lebih sederhana.");
    expect(html).toContain("FLUX.2 KLEIN 9B");
    expect(html).toContain("FAL.AI · FLUX.3 KLEIN");
    expect(html).toContain("/api/v1/ai/generate");
    expect(html).not.toContain('id="chatHistory"');
    expect(html).not.toContain('id="steps"');
  });
});
