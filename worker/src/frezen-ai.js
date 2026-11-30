import { requirePrivateAccess } from "./security/private-access.js";
import { sameOriginMutation } from "./security/surface-firewall.js";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
const MAX_BODY_BYTES = 450_000;
const MAX_PROMPT_CHARS = 550;
const MAX_AVOID_CHARS = 100;
const MAX_REFERENCE_DATA_URL_CHARS = 350_000;
const IMAGE_OUTPUT_SIZE = 512;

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
    description: "one single small crop seed, a simple oval or bean-shaped seed, resting on a tiny soil patch",
    forbid: "absolutely no sprout, no germination, no roots above soil, no stem, no leaves, no buds, no flowers, no fruit, no vegetables, no harvest",
  },
  sprout: {
    description: "one newly germinated crop sprout, a very short stem with exactly two tiny cotyledon leaves and a small seed at its base",
    forbid: "no mature plant, no large leaves, no buds, no flowers, no fruit, no berries, no vegetables, no harvest",
  },
  young: {
    description: "one small young vegetative crop plant with a short stem and three to five simple leaves",
    forbid: "no flowers, no blossoms, no buds, no fruit, no berries, no vegetables, no harvest",
  },
  mature: {
    description: "one fully grown leafy crop plant before reproduction, with a complete healthy leaf structure",
    forbid: "no flowers, no blossoms, no buds, no fruit, no berries, no vegetables, no harvest",
  },
  flowering: {
    description: "one mature crop plant with a few clearly visible flowers and no developed fruit",
    forbid: "no fruit, no berries, no vegetables, no produce, no harvest",
  },
  fruiting: {
    description: "one crop plant beginning to fruit, with a small number of clearly visible developing fruits attached to the plant",
    forbid: "no piles of harvested produce, no baskets, no extra detached fruit, no oversized fully ripe fruit",
  },
  harvest: {
    description: "one crop plant at harvest stage, with its mature ripe produce clearly visible and attached, plus at most one small harvested sample beside it",
    forbid: "no seed-only appearance, no early sprout, no empty plant, no baskets or decorative props",
  },
};

const CATEGORY_GUIDANCE = {
  character: "one complete game character sprite, full body, readable silhouette, simple readable pose",
  creature: "one complete game creature sprite, full body, clear anatomy and silhouette",
  prop: "one standalone game-world prop, clear recognizable shape, front or three-quarter view",
  item: "one collectible inventory item icon, centered, instantly readable at small size",
  nature: "one natural game asset such as a tree, rock, flower, bush or plant, clean silhouette",
  crop: "one single crop plant or seed sprite at exactly one selected growth stage",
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

  let cropStage = null;
  if (category === "crop") {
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
      seed,
      cropStage,
      referenceImage,
    },
  };
}

export function buildPixelPrompt(input) {
  const parts = [
    "Create one original, hand-crafted 2D video-game pixel sprite. This must look like actual low-resolution game art made by a pixel artist, not AI concept art.",
    "Asset: " + input.prompt,
    "Category: " + CATEGORY_GUIDANCE[input.category],
    "Art direction: " + STYLE_GUIDANCE[input.style],
    "Target design: simple readable silhouette, few deliberate color clusters, flat controlled shading, crisp square pixels, consistent light direction.",
    "Use a restrained palette. Avoid tiny decorative details, excessive highlights, gradients, glossy surfaces, soft shadows, painterly texture, smooth vector curves, 3D rendering, and photorealism.",
    "Composition: one isolated asset, centered with clear padding, no cropped parts, no extra props, no text, no labels, no watermark, no signature, no frame, no mockup.",
    "Do not draw an outline around the asset. A precise one-pixel outline is added by the pixel processor when the outline option is enabled.",
    BACKGROUND_GUIDANCE[input.background],
  ];

  if (input.category === "crop") {
    const stage = CROP_STAGE_GUIDANCE[input.cropStage];
    parts.push("STRICT CROP STAGE LOCK. Selected stage: " + input.cropStage.toUpperCase() + ". " + stage.description + ".");
    parts.push("Forbidden at this stage: " + stage.forbid + ".");
    parts.push("Show exactly one crop asset in this exact stage. Do not combine stages or show a growth comparison.");
  }

  if (input.category === "tileset") {
    parts.push("Keep all 16 tiles inside a precise four-column by four-row square grid, with consistent tile dimensions and no gaps between cells.");
  }

  if (input.referenceImage) {
    parts.push("Use reference image 0 to preserve the same crop species, leaf language, proportions, palette, lighting, and handmade pixel-art style. Change only what is required by the selected growth stage. The strict stage lock overrides any fruit, flower, leaf, or shape visible in the reference.");
  }

  if (input.avoid) parts.push("Additional details to avoid: " + input.avoid + ".");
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
  form.set("width", String(IMAGE_OUTPUT_SIZE));
  form.set("height", String(IMAGE_OUTPUT_SIZE));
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
      seed: input.seed,
      crop_stage: input.cropStage,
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
