import { requirePrivateAccess } from "./security/private-access.js";
import { sameOriginMutation } from "./security/surface-firewall.js";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";
const MAX_BODY_BYTES = 12_000;
const MAX_PROMPT_CHARS = 550;
const MAX_AVOID_CHARS = 100;
const ALLOWED_CATEGORIES = new Set([
  "character", "creature", "prop", "item", "nature", "crop", "tileset", "environment", "ui", "effect",
]);
const ALLOWED_STYLES = new Set([
  "handcrafted", "cozy-farm", "classic-rpg", "fantasy", "dark-dungeon", "sci-fi", "cute",
]);
const ALLOWED_SIZES = new Set([16, 24, 32, 48, 64, 96, 128]);
const ALLOWED_STEPS = new Set([4, 8]);

const ALLOWED_CROP_STAGES = new Set([
  "seed", "sprout", "young", "mature", "flowering", "fruiting", "harvest",
]);
const CROP_STAGE_GUIDANCE = {
  seed: "a newly planted seed, tiny and just visible in the soil",
  sprout: "an early sprout with a short stem and the first small leaves",
  young: "a young growing plant with several leaves and a slender stem",
  mature: "a fully grown leafy plant before flowering or harvest",
  flowering: "a mature plant in bloom with clearly visible flowers",
  fruiting: "a fruiting plant with visible ripe produce attached",
  harvest: "a harvested crop bundle or produce-ready plant with clearly visible yield",
};

const CATEGORY_GUIDANCE = {
  character: "one complete game character sprite, full body, readable silhouette, simple readable pose",
  creature: "one complete game creature sprite, full body, clear anatomy and silhouette",
  prop: "one standalone game-world prop, clear recognizable shape, front or three-quarter view",
  item: "one collectible inventory item icon, centered, instantly readable at small size",
  nature: "one natural game asset such as a tree, rock, flower, bush or plant, clean silhouette",
  crop: "one farm crop sprite at a clear growth stage, visible leaves and produce where appropriate",
  tileset: "a compact 4 by 4 sheet of square terrain tiles, aligned grid, consistent tile scale, no labels",
  environment: "one small top-down game environment scene, carefully organized pixel clusters",
  ui: "one original game UI icon or small interface asset, centered and readable",
  effect: "one game visual effect sprite such as sparkles, particles, smoke or magic burst, isolated",
};

const STYLE_GUIDANCE = {
  handcrafted: "handcrafted 16-bit pixel art, restrained cohesive palette, deliberate pixel clusters",
  "cozy-farm": "cozy farming RPG pixel art, warm natural colors, handcrafted 16-bit game aesthetic",
  "classic-rpg": "classic 16-bit RPG pixel art, bold readable shapes, limited retro game palette",
  fantasy: "fantasy adventure pixel art, rich but controlled colors, clean readable sprite design",
  "dark-dungeon": "moody dungeon crawler pixel art, deep muted palette, crisp highlights",
  "sci-fi": "retro sci-fi pixel art, clean technological shapes, controlled neon accents",
  cute: "cute compact pixel art, soft cheerful palette, expressive simple shapes",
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

  const background = input.background === undefined ? "solid" : input.background;
  if (!["solid", "transparent-key"].includes(background)) return { error: "INVALID_BACKGROUND" };
  if (input.avoid !== undefined && typeof input.avoid !== "string") return { error: "INVALID_AVOID" };
  const avoid = typeof input.avoid === "string" ? input.avoid.trim() : "";
  if (avoid.length > MAX_AVOID_CHARS) return { error: "AVOID_TOO_LONG" };

  const steps = input.steps ?? 4;
  if (typeof steps !== "number" || !ALLOWED_STEPS.has(steps)) return { error: "INVALID_STEPS" };

  const rawSeed = input.seed;
  let seed = null;
  if (rawSeed !== undefined && rawSeed !== null) {
    seed = rawSeed;
    if (typeof seed !== "number" || !Number.isSafeInteger(seed) || seed < 0 || seed > 2_147_483_647) {
      return { error: "INVALID_SEED" };
    }
  }

  return {
    input: {
      prompt,
      category,
      style,
      pixelSize,
      background,
      avoid,
      steps,
      seed,
      cropStage,
    },
  };
}

export function buildPixelPrompt(input) {
  const parts = [
    "Create one original 2D video game pixel-art asset.",
    "Asset description: " + input.prompt,
    "Asset category: " + CATEGORY_GUIDANCE[input.category],
    "Art direction: " + STYLE_GUIDANCE[input.style],
    "Target pixel canvas: " + input.pixelSize + " by " + input.pixelSize + " pixels. Keep the design simple enough to remain readable at this resolution.",
    "Use crisp square pixels, deliberate pixel clusters, clean edges, a compact cohesive palette, consistent light direction, and clear value separation.",
    "No anti-aliasing, no blur, no painterly texture, no photorealism, no 3D render, no glossy AI gradients.",
    "Use a natural handcrafted game-art composition with a strong readable silhouette. Do not imitate a named game, franchise, artist, or copyrighted character.",
    "Show only the requested asset. No text, labels, watermark, signature, mockup, border, UI frame, or extra objects.",
  ];

  if (input.category === "crop") {
    parts.push("Crop growth stage: " + CROP_STAGE_GUIDANCE[input.cropStage] + ". Generate only this selected growth stage, not a comparison sheet.");
  }

  if (input.category === "tileset") {
    parts.push("Keep all 16 tiles inside a precise four-column by four-row square grid, with consistent tile dimensions and no gaps between cells.");
  } else {
    parts.push("Center the full asset with comfortable padding. Do not crop any part of it.");
  }

  if (input.background === "transparent-key") {
    parts.push("Place the asset on a perfectly flat, uniform pure magenta background (#FF00FF), with no texture, gradient, shadows, floor, or background objects. Keep magenta out of the asset itself.");
  } else {
    parts.push("Use a plain single-color neutral background, separated clearly from the asset. No scenery.");
  }

  if (input.avoid) parts.push("Avoid: " + input.avoid + ".");
  return parts.join(" ");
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
    const result = await env.AI.run(IMAGE_MODEL, {
      prompt,
      steps: input.steps,
      ...(input.seed === null ? {} : { seed: input.seed }),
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
      seed: input.seed,
      crop_stage: input.cropStage,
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
      message: "Model gambar tidak dapat menyelesaikan permintaan. Coba lagi dengan prompt yang lebih sederhana.",
    }, 502, requestId);
  }
}
