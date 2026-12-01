import { requirePrivateAccess } from "./security/private-access.js";
import { sameOriginMutation } from "./security/surface-firewall.js";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
const MAX_BODY_BYTES = 450_000;
const MAX_PROMPT_CHARS = 550;
const MAX_AVOID_CHARS = 100;
const MAX_REFERENCE_DATA_URL_CHARS = 350_000;
const IMAGE_OUTPUT_SIZE = 512;
const DEFAULT_MONOCHROME_COLOR = "#6b9f55";
const ALLOWED_SHEET_MODES = new Set(["static", "animation", "crop-growth"]);
const ALLOWED_ANIMATION_FRAMES = new Set([4, 6]);
const CROP_GROWTH_FRAME_COUNT = 7;

const ALLOWED_CATEGORIES = new Set([
  "character", "creature", "prop", "item", "nature", "crop", "tileset", "environment", "ui", "effect",
]);
const ALLOWED_STYLES = new Set([
  "handcrafted", "cozy-farm", "classic-rpg", "fantasy", "dark-dungeon", "sci-fi", "cute",
]);
const ALLOWED_SIZES = new Set([16, 24, 32, 48, 64, 96, 128]);
const ALLOWED_BACKGROUNDS = new Set(["dark", "solid", "transparent-key"]);
const ALLOWED_CROP_STAGES = new Set([
  "seed", "sprout", "young", "mature", "flowering", "fruiting", "harvest",
]);

const CROP_STAGE_GUIDANCE = {
  seed: {
    description: "one small brown seed, not germinated",
    forbid: "no roots, sprout, stem, leaves, buds, flowers, or fruit",
  },
  sprout: {
    description: "one newly germinated seed with a short shoot and exactly two tiny cotyledon leaves",
    forbid: "no mature foliage, buds, flowers, berries, or fruit",
  },
  young: {
    description: "one small vegetative plant with a short stem and three to five leaves",
    forbid: "no buds, flowers, berries, or fruit",
  },
  mature: {
    description: "one fully grown leafy plant before flowering or fruiting",
    forbid: "no buds, flowers, berries, or fruit",
  },
  flowering: {
    description: "one mature plant with two or three small visible flowers",
    forbid: "no berries, fruit, or harvested produce",
  },
  fruiting: {
    description: "one plant with two or three small developing fruits attached",
    forbid: "no detached fruits, baskets, or harvested piles",
  },
  harvest: {
    description: "one mature plant with ripe produce attached and no more than one small sample beside it",
    forbid: "no seed-only form, no sprout, no empty plant, no baskets or extra props",
  },
};

const CATEGORY_GUIDANCE = {
  character: "one complete game character sprite, full body, readable silhouette, simple readable pose",
  creature: "one complete game creature sprite, full body, clear anatomy and silhouette",
  prop: "one standalone game-world prop, clear recognizable shape, front or three-quarter view",
  item: "one collectible inventory item icon, centered, instantly readable at small size",
  nature: "one natural game asset such as a tree, rock, flower, bush or plant, clean silhouette",
  crop: "one consistent crop species with a recognizable plant shape and stable visual identity",
  tileset: "a compact 4 by 4 sheet of square terrain tiles, aligned grid, consistent tile scale, no labels",
  environment: "one small top-down game environment scene, carefully organized pixel clusters",
  ui: "one original game UI icon or small interface asset, centered and readable",
  effect: "one game visual effect sprite such as sparkles, particles, smoke or magic burst, isolated",
};

const STYLE_GUIDANCE = {
  handcrafted: "hand-authored retro game pixel art, compact 8-to-16-color palette, deliberate chunky pixel clusters, imperfect handmade charm",
  "cozy-farm": "handcrafted cozy farming RPG pixel art, warm earthy palette, simple chunky shapes, restrained highlights",
  "classic-rpg": "classic 16-bit RPG sprite art, limited palette, clear silhouette, crisp cluster shading",
  fantasy: "handmade fantasy adventure pixel art, controlled jewel-tone palette, restrained highlights and shadows",
  "dark-dungeon": "handmade dungeon-crawler pixel art, limited charcoal and muted accent palette, crisp readable shapes",
  "sci-fi": "retro sci-fi pixel sprite art, limited cool palette, blocky forms, restrained neon accents",
  cute: "handcrafted cute game pixel art, simple rounded clusters, small cheerful palette, no glossy finish",
};

const BACKGROUND_GUIDANCE = {
  dark: "Use a perfectly flat deep charcoal-navy background color #111722. Keep the background completely uniform: no texture, no gradient, no floor, no cast shadow, no scenery.",
  solid: "Use a perfectly flat warm light-neutral background color #D8D3C7. Keep the background completely uniform: no texture, no gradient, no floor, no cast shadow, no scenery.",
  "transparent-key": "Use a perfectly flat pure magenta background color #FF00FF for color-key removal. Keep magenta completely out of the asset. No texture, gradient, floor, shadow, or scenery.",
};

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store, no-cache, must-revalidate",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

const json = (data, status = 200, requestId = crypto.randomUUID()) =>
  new Response(JSON.stringify({ ...data, request_id: requestId }), {
    status,
    headers: { ...JSON_HEADERS, "x-request-id": requestId },
  });

function isOwner(access) {
  return String(access?.role ?? "").trim().toUpperCase() === "OWNER";
}

async function requireOwner(request, env, requestId) {
  const access = await requirePrivateAccess(request, env, requestId);
  if (access instanceof Response) return access;
  if (!isOwner(access)) {
    return json({
      error: "OWNER_ONLY",
      message: "Frezen Pixel Lab hanya tersedia untuk akun Owner.",
    }, 403, requestId);
  }
  return access;
}

export function isFrezenAiConfigured(env) {
  return String(env?.FREZEN_AI_ENABLED ?? "false").toLowerCase() === "true"
    && typeof env?.AI?.run === "function";
}

function isReferenceDataUrl(value) {
  return typeof value === "string"
    && value.length <= MAX_REFERENCE_DATA_URL_CHARS
    && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function normalizeGenerationInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "INVALID_BODY" };
  }

  const prompt = typeof input.prompt === "string" ? input.prompt.trim() : "";
  if (!prompt) return { error: "PROMPT_REQUIRED" };
  if (prompt.length > MAX_PROMPT_CHARS) return { error: "PROMPT_TOO_LONG" };

  const category = typeof input.category === "string" ? input.category : "";
  if (!ALLOWED_CATEGORIES.has(category)) return { error: "INVALID_CATEGORY" };

  const sheetMode = input.sheetMode === undefined ? "static" : input.sheetMode;
  if (typeof sheetMode !== "string" || !ALLOWED_SHEET_MODES.has(sheetMode)) {
    return { error: "INVALID_SHEET_MODE" };
  }
  if (sheetMode === "crop-growth" && category !== "crop") {
    return { error: "INVALID_SHEET_MODE" };
  }

  let frameCount = null;
  if (sheetMode === "animation") {
    frameCount = input.frameCount === undefined ? 4 : input.frameCount;
    if (typeof frameCount !== "number" || !Number.isInteger(frameCount) || !ALLOWED_ANIMATION_FRAMES.has(frameCount)) {
      return { error: "INVALID_FRAME_COUNT" };
    }
  } else if (input.frameCount !== undefined) {
    return { error: "INVALID_FRAME_COUNT" };
  }

  let cropStage = null;
  if (category === "crop" && sheetMode !== "crop-growth") {
    cropStage = input.cropStage === undefined ? "mature" : input.cropStage;
    if (typeof cropStage !== "string" || !ALLOWED_CROP_STAGES.has(cropStage)) {
      return { error: "INVALID_CROP_STAGE" };
    }
  } else if (input.cropStage !== undefined) {
    return { error: "INVALID_CROP_STAGE" };
  }

  const style = typeof input.style === "string" ? input.style : "handcrafted";
  if (!ALLOWED_STYLES.has(style)) return { error: "INVALID_STYLE" };

  const pixelSize = input.pixelSize;
  if (typeof pixelSize !== "number" || !Number.isInteger(pixelSize) || !ALLOWED_SIZES.has(pixelSize)) {
    return { error: "INVALID_PIXEL_SIZE" };
  }

  const background = input.background === undefined ? "dark" : input.background;
  if (typeof background !== "string" || !ALLOWED_BACKGROUNDS.has(background)) {
    return { error: "INVALID_BACKGROUND" };
  }

  if (input.avoid !== undefined && typeof input.avoid !== "string") return { error: "INVALID_AVOID" };
  const avoid = typeof input.avoid === "string" ? input.avoid.trim() : "";
  if (avoid.length > MAX_AVOID_CHARS) return { error: "AVOID_TOO_LONG" };

  const outline = input.outline === undefined ? true : input.outline;
  if (typeof outline !== "boolean") return { error: "INVALID_OUTLINE" };

  const monochromeColor = input.monochromeColor === undefined
    ? DEFAULT_MONOCHROME_COLOR
    : input.monochromeColor;
  if (typeof monochromeColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(monochromeColor)) {
    return { error: "INVALID_MONOCHROME_COLOR" };
  }

  const rawSeed = input.seed;
  let seed = null;
  if (rawSeed !== undefined && rawSeed !== null) {
    seed = rawSeed;
    if (typeof seed !== "number" || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_147_483_647) {
      return { error: "INVALID_SEED" };
    }
  }

  const referenceImage = input.referenceImage === undefined ? null : input.referenceImage;
  if (referenceImage !== null && !isReferenceDataUrl(referenceImage)) {
    return { error: "INVALID_REFERENCE_IMAGE" };
  }

  return {
    input: {
      prompt,
      category,
      style,
      pixelSize,
      background,
      avoid,
      outline,
      monochromeColor,
      seed,
      cropStage,
      sheetMode,
      frameCount,
      referenceImage,
    },
  };
}

export function getOutputDimensions(input) {
  if (input.sheetMode === "crop-growth") {
    return { width: CROP_GROWTH_FRAME_COUNT * 256, height: 256, frameCount: CROP_GROWTH_FRAME_COUNT };
  }
  if (input.sheetMode === "animation") {
    return { width: input.frameCount * 256, height: 256, frameCount: input.frameCount };
  }
  return { width: IMAGE_OUTPUT_SIZE, height: IMAGE_OUTPUT_SIZE, frameCount: 1 };
}

export function buildPixelPrompt(input) {
  const dimensions = getOutputDimensions(input);
  const parts = [
    "Create a production-ready hand-crafted 2D game pixel sprite, not concept art or a painted illustration.",
    "Asset: " + input.prompt,
    "Category: " + (input.category === "tileset" && input.sheetMode !== "static"
      ? "one consistent game tile subject repeated across the selected frame layout"
      : CATEGORY_GUIDANCE[input.category]),
    "Style: " + STYLE_GUIDANCE[input.style],
    "Use deliberate chunky pixel clusters, crisp square pixels, a readable silhouette, and consistent pixel scale. Avoid soft gradients, blur, painterly texture, 3D, photorealism, glossy finish, cast shadow, floor, lettering, watermark, mockup, and unrelated objects.",
    "STRICT MONOCHROME PALETTE: base color " + input.monochromeColor + ". Use only this one hue with four or five discrete lightness levels from dark to light. Keep the hue constant in every shade; do not mix other hues, complementary colors, rainbow colors, or colored gradient shifts.",
    "Do not draw an outline; a one-pixel black outline is added after generation when selected.",
    "Background: " + BACKGROUND_GUIDANCE[input.background],
  ];

  if (input.sheetMode === "animation") {
    parts.push("HORIZONTAL ANIMATION SPRITESHEET: exactly " + input.frameCount + " equal square frames in one single row, left to right, with no gutters, no gaps, no labels, and no extra frames. Every cell must contain the same exact asset with the same silhouette, proportions, scale, palette, and ground pivot. Change only the pose or small animation details from frame to frame. Canvas dimensions: " + dimensions.width + "x" + dimensions.height + " pixels.");
  } else if (input.sheetMode === "crop-growth") {
    parts.push("HORIZONTAL CROP GROWTH SPRITESHEET: exactly seven equal square cells in one row, left to right. Stage 1 seed: one seed only, with no root or shoot. Stage 2 sprout: short shoot with two tiny cotyledon leaves. Stage 3 young: small plant with three to five leaves and no flower or fruit. Stage 4 mature: full leafy plant before flowering. Stage 5 flowering: same plant with small flowers and no fruit. Stage 6 fruiting: same plant with a few developing fruits attached. Stage 7 harvest: same plant with ripe produce attached. All seven cells must show the same crop species and keep the same leaf design, stem style, palette, soil anchor, and scale. Only the growth stage changes. No extra plants, detached produce, text, labels, or duplicate stages. Canvas dimensions: " + dimensions.width + "x" + dimensions.height + " pixels.");
  } else {
    parts.push("Render as one isolated centered sprite on a square 512x512 canvas.");
  }

  if (input.category === "crop" && input.sheetMode !== "crop-growth") {
    const stage = CROP_STAGE_GUIDANCE[input.cropStage];
    parts.push("STRICT STAGE LOCK [" + input.cropStage.toUpperCase() + "]: " + stage.description + ".");
    parts.push("FORBIDDEN: " + stage.forbid + ". Never show another stage or a comparison sheet.");
  }

  if (input.category === "tileset" && input.sheetMode === "static") {
    parts.push("Keep all 16 tiles in a precise four-column by four-row grid, equal square cells, consistent tile scale.");
  }

  if (input.referenceImage) {
    parts.push("Reference image 0 is the canonical source asset. Preserve its subject identity, recognizable silhouette, proportions, pixel scale, and distinctive design. Do not invent a replacement or unrelated subject. For sheets, repeat this same design in every frame; change only the requested pose or growth stage.");
  }

  if (input.avoid) parts.push("Avoid: " + input.avoid + ".");
  return parts.join(" ");
}

function decodeReferenceImage(dataUrl) {
  if (!isReferenceDataUrl(dataUrl)) {
    throw new TypeError("Reference image must be a PNG data URL.");
  }

  const encoded = dataUrl.slice("data:image/png;base64,".length);
  const binary = atob(encoded);
  if (!binary.length || binary.length > 250_000) {
    throw new RangeError("Reference image is too large.");
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (signature.some((value, index) => bytes[index] !== value)) {
    throw new TypeError("Reference image is not a valid PNG.");
  }
  return bytes;
}

export function createWorkersAiMultipart(input, prompt) {
  const form = new FormData();
  form.set("prompt", prompt);
  const dimensions = getOutputDimensions(input);
  form.set("width", String(dimensions.width));
  form.set("height", String(dimensions.height));
  form.set("guidance", "4.5");

  if (input.seed !== null) form.set("seed", String(input.seed));

  if (input.referenceImage) {
    const bytes = decodeReferenceImage(input.referenceImage);
    form.set("input_image_0", new Blob([bytes], { type: "image/png" }), "pixel-reference.png");
  }

  const serialized = new Response(form);
  return {
    body: serialized.body,
    contentType: serialized.headers.get("content-type"),
  };
}

export async function getFrezenAiStatus(request, env) {
  const requestId = crypto.randomUUID();
  const access = await requireOwner(request, env, requestId);
  if (access instanceof Response) return access;
  if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED" }, 405, requestId);

  const configured = isFrezenAiConfigured(env);
  return json({
    configured,
    model: IMAGE_MODEL,
    provider: "Cloudflare Workers AI",
    output: "image/jpeg",
    pixel_sizes: Array.from(ALLOWED_SIZES),
    categories: Array.from(ALLOWED_CATEGORIES),
    crop_stages: Array.from(ALLOWED_CROP_STAGES),
    backgrounds: Array.from(ALLOWED_BACKGROUNDS),
    outline: true,
    image_reference: true,
    sheet_modes: Array.from(ALLOWED_SHEET_MODES),
    animation_frame_counts: Array.from(ALLOWED_ANIMATION_FRAMES),
    monochrome_palette: true,
    message: configured
      ? "Frezen Pixel Lab siap membuat asset."
      : "Aktifkan FREZEN_AI_ENABLED dan binding Workers AI untuk menggunakan Pixel Lab.",
  }, 200, requestId);
}

export async function postFrezenAiGenerate(request, env) {
  const requestId = crypto.randomUUID();
  const access = await requireOwner(request, env, requestId);
  if (access instanceof Response) return access;
  if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405, requestId);
  if (!sameOriginMutation(request)) return json({ error: "CROSS_ORIGIN_REQUEST_BLOCKED" }, 403, requestId);

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return json({ error: "REQUEST_TOO_LARGE" }, 413, requestId);

  let rawBody;
  try {
    rawBody = await request.text();
  } catch {
    return json({ error: "INVALID_BODY" }, 400, requestId);
  }
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
    return json({ error: "REQUEST_TOO_LARGE" }, 413, requestId);
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: "INVALID_JSON" }, 400, requestId);
  }

  const normalized = normalizeGenerationInput(body);
  if (normalized.error) return json({ error: normalized.error }, 400, requestId);
  if (!isFrezenAiConfigured(env)) {
    return json({
      error: "AI_NOT_CONFIGURED",
      message: "Frezen Pixel Lab belum dikonfigurasi pada environment ini.",
    }, 503, requestId);
  }

  const input = normalized.input;
  const prompt = buildPixelPrompt(input);
  try {
    const multipart = createWorkersAiMultipart(input, prompt);
    const result = await env.AI.run(IMAGE_MODEL, {
      multipart: {
        body: multipart.body,
        contentType: multipart.contentType,
      },
    });

    const image = result?.image;
    if (typeof image !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(image) || image.length > 16_000_000) {
      return json({
        error: "AI_INVALID_IMAGE_RESPONSE",
        message: "Model mengembalikan gambar dengan format yang tidak valid.",
      }, 502, requestId);
    }

    return json({
      image: "data:image/jpeg;base64," + image,
      model: IMAGE_MODEL,
      category: input.category,
      style: input.style,
      pixel_size: input.pixelSize,
      background: input.background,
      outline: input.outline,
      monochrome_color: input.monochromeColor,
      seed: input.seed,
      crop_stage: input.cropStage,
      sheet_mode: input.sheetMode,
      frame_count: getOutputDimensions(input).frameCount,
      reference_used: Boolean(input.referenceImage),
      prompt,
    }, 200, requestId);
  } catch (error) {
    console.error("Frezen Pixel Lab image generation failed", {
      requestId,
      model: IMAGE_MODEL,
      message: String(error?.message || error).slice(0, 180),
    });
    return json({
      error: "AI_GENERATION_FAILED",
      message: "Model gambar tidak dapat menyelesaikan permintaan. Periksa ketersediaan model FLUX.2 klein 9B pada akun Cloudflare atau coba lagi.",
    }, 502, requestId);
  }
}
