import { requirePrivateAccess } from "./security/private-access.js";
import { sameOriginMutation } from "./security/surface-firewall.js";

const IMAGE_MODEL = "@cf/black-forest-labs/flux-2-klein-9b";
const FAL_TEXT_ENDPOINT = "blackforestlabs/flux-3/klein/text-to-image";
const FAL_EDIT_ENDPOINT = "blackforestlabs/flux-3/klein/edit-image";
const FAL_QUEUE_JOB_BASE = "https://queue.fal.run/blackforestlabs/flux-3/requests";
const FAL_PRICE_TIERS = [
  { maxDimension: 768, estimateUsd: 0.008 },
  { maxDimension: 1024, estimateUsd: 0.009 },
  { maxDimension: 1536, estimateUsd: 0.011 },
  { maxDimension: 2048, estimateUsd: 0.014 },
];
const MAX_BODY_BYTES = 450_000;
const MAX_PROMPT_CHARS = 550;
const MAX_AVOID_CHARS = 100;
const MAX_REFERENCE_DATA_URL_CHARS = 350_000;
const IMAGE_OUTPUT_SIZE = 512;
const DEFAULT_CROP_LEAF_COLOR = "#6b9f55";
const DEFAULT_CROP_PRODUCE_COLOR = "#d95745";
const DEFAULT_TREE_BARK_COLOR = "#8b5a35";
const DEFAULT_TREE_LEAF_COLOR = "#6b9f55";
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
    description: "one mature plant with two or three small visible flowers in natural crop-specific colors and a sturdy darker olive-brown stem",
    forbid: "no berries, fruit, or harvested produce",
  },
  fruiting: {
    description: "one mature plant with two or three small developing fruits in natural crop-specific colors attached to a darker earthy olive-brown stem",
    forbid: "no detached fruits, baskets, or harvested piles",
  },
  harvest: {
    description: "one mature plant with ripe produce in its natural species-specific ripe colors and a sturdy muted earthy olive-brown stem, with no more than one small sample beside it",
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
  handcrafted: "hand-authored retro game pixel art, deliberate chunky pixel clusters, imperfect handmade charm",
  "cozy-farm": "handcrafted cozy farming RPG pixel art, warm earthy palette, simple chunky shapes, restrained highlights",
  "classic-rpg": "classic 16-bit RPG sprite art, limited palette, clear silhouette, crisp cluster shading",
  fantasy: "handmade fantasy adventure pixel art, controlled jewel-tone palette, restrained highlights and shadows",
  "dark-dungeon": "handmade dungeon-crawler pixel art, limited charcoal and muted accent palette, crisp readable shapes",
  "sci-fi": "retro sci-fi pixel sprite art, limited cool palette, blocky forms, restrained neon accents",
  cute: "handcrafted cute game pixel art, simple rounded clusters, small cheerful palette, no glossy finish",
};

const BACKGROUND_GUIDANCE = {
  dark: "flat #111722 charcoal, no texture or shadow",
  solid: "flat #D8D3C7 warm neutral, no texture or shadow",
  "transparent-key": "flat #FF00FF key background, no texture or shadow",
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

export function isFalAiConfigured(env) {
  return String(env?.FAL_AI_ENABLED ?? "false").trim().toLowerCase() === "true"
    && String(env?.FAL_AI_PAID_USAGE_APPROVED ?? "false").trim().toLowerCase() === "true"
    && typeof env?.FAL_KEY === "string"
    && env.FAL_KEY.trim().length > 0;
}

export function getDefaultAiProvider(workersConfigured, falConfigured) {
  if (workersConfigured) return "workers";
  return falConfigured ? "fal" : "workers";
}

export function estimateFalCostUsd(input) {
  const dimensions = getOutputDimensions(input);
  const maxDimension = Math.max(dimensions.width, dimensions.height);
  const tier = FAL_PRICE_TIERS.find((item) => maxDimension <= item.maxDimension)
    ?? FAL_PRICE_TIERS[FAL_PRICE_TIERS.length - 1];
  return tier.estimateUsd;
}

export function buildFalImageRequest(input, prompt) {
  const dimensions = getOutputDimensions(input);
  const endpoint = input.referenceImage ? FAL_EDIT_ENDPOINT : FAL_TEXT_ENDPOINT;
  const body = {
    prompt,
    image_size: { width: dimensions.width, height: dimensions.height },
    num_images: 1,
    output_format: "png",
    sync_mode: true,
    enable_prompt_expansion: false,
    enable_safety_checker: true,
  };
  if (input.seed !== null) body.seed = input.seed;
  if (input.referenceImage) body.image_urls = [input.referenceImage];
  return { endpoint, body };
}

export function isWorkersAiQuotaExceeded(error) {
  const message = String(error?.message || error).toLowerCase();
  return message.includes("4006")
    && message.includes("neurons")
    && (message.includes("daily") || message.includes("allocation"));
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

  const usesCustomPalette = category === "crop" || category === "nature";
  const primaryPaletteColor = usesCustomPalette
    ? (input.primaryPaletteColor ?? (category === "crop" ? input.monochromeColor : undefined)
      ?? (category === "crop" ? DEFAULT_CROP_LEAF_COLOR : DEFAULT_TREE_BARK_COLOR))
    : null;
  const secondaryPaletteColor = usesCustomPalette
    ? (input.secondaryPaletteColor ?? (category === "crop" ? input.cropFruitColor : undefined)
      ?? (category === "crop" ? DEFAULT_CROP_PRODUCE_COLOR : DEFAULT_TREE_LEAF_COLOR))
    : null;
  if (usesCustomPalette && (typeof primaryPaletteColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(primaryPaletteColor))) {
    return { error: "INVALID_PRIMARY_PALETTE_COLOR" };
  }
  if (usesCustomPalette && (typeof secondaryPaletteColor !== "string" || !/^#[0-9a-fA-F]{6}$/.test(secondaryPaletteColor))) {
    return { error: "INVALID_SECONDARY_PALETTE_COLOR" };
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
      primaryPaletteColor,
      secondaryPaletteColor,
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
    return {
      width: 1024,
      height: 512,
      frameCount: CROP_GROWTH_FRAME_COUNT,
      columns: 4,
      rows: 2,
      cellSize: 256,
    };
  }
  if (input.sheetMode === "animation") {
    const columns = input.frameCount === 4 ? 2 : 3;
    const rows = Math.ceil(input.frameCount / columns);
    const cellSize = 512;
    return {
      width: columns * cellSize,
      height: rows * cellSize,
      frameCount: input.frameCount,
      columns,
      rows,
      cellSize,
    };
  }
  return {
    width: IMAGE_OUTPUT_SIZE,
    height: IMAGE_OUTPUT_SIZE,
    frameCount: 1,
    columns: 1,
    rows: 1,
    cellSize: IMAGE_OUTPUT_SIZE,
  };
}

export function buildPixelPrompt(input) {
  const dimensions = getOutputDimensions(input);
  const category = input.category === "tileset" && input.sheetMode !== "static"
    ? "one consistent game tile subject repeated across the selected frame layout"
    : CATEGORY_GUIDANCE[input.category];
  const parts = [
    "Handcrafted 2D game pixel sprite.",
    "Asset: " + input.prompt,
    "Category: " + category,
    "Style: " + STYLE_GUIDANCE[input.style],
    "Crisp chunky pixels and clear silhouette; no blur, 3D, smooth gradients, text, shadows or extra props.",
    input.category === "crop"
      ? "CROP COLORS: leaves use " + input.primaryPaletteColor + "; fruit/vegetables use " + input.secondaryPaletteColor + ". Build 2–5 close natural shade variations around each color. Produce must contrast with foliage; flowers stay natural and stems earthy brown."
      : (input.category === "nature"
        ? "NATURE/TREE COLORS: bark and trunk use " + input.primaryPaletteColor + "; leaves use " + input.secondaryPaletteColor + ". Build 2–5 close natural shade variations around each color. Keep wood and foliage distinct; preserve natural colors for flowers, stones and other materials."
        : "NATURAL PALETTE: use about 2–5 closely related shades for each main material, with pixel-stepped highlights and shadows. Keep material colors distinct; avoid monochrome, single-hue recoloring and random rainbow accents."),
    "Outline: add a 1px black edge only when enabled.",
    "Background: " + BACKGROUND_GUIDANCE[input.background],
  ];

  if (input.sheetMode === "animation") {
    parts.push("ANIMATION GRID: exactly " + input.frameCount + " equal square frames in " + dimensions.columns + " columns by " + dimensions.rows + " rows. Read left-to-right, top-to-bottom. Keep the same exact asset, silhouette, size, palette and ground anchor; change pose only. No labels or extra subjects. Canvas: " + dimensions.width + "x" + dimensions.height + ".");
  } else if (input.sheetMode === "crop-growth") {
    parts.push("CROP GRID: 4 columns x 2 rows of equal square cells. Row 1: seed, sprout, young plant, mature plant. Row 2: flowering plant, fruiting plant, harvest-ready plant, blank. Same crop species named by the user in all 7 nonblank cells. Progress seed to ripe. Custom leaf color is for foliage; fruit/vegetables use " + input.secondaryPaletteColor + " in fruiting and harvest cells. Keep 2–5 natural pixel shades per color. Final fruiting/harvest cells need visibly ripe species-specific produce and darker muted earthy olive-brown mature stems. Keep scale and soil anchor. Canvas: " + dimensions.width + "x" + dimensions.height + ".");
  } else {
    parts.push("One centered sprite on a square 512x512 canvas.");
  }

  if (input.category === "crop" && input.sheetMode !== "crop-growth") {
    const stage = CROP_STAGE_GUIDANCE[input.cropStage];
    parts.push("STRICT STAGE LOCK [" + input.cropStage.toUpperCase() + "]: " + stage.description + ".");
    parts.push("FORBIDDEN: " + stage.forbid + ".");
  }

  if (input.category === "tileset" && input.sheetMode === "static") {
    parts.push("Keep 16 tiles in a precise 4x4 grid of equal square cells.");
  }

  if (input.referenceImage) {
    parts.push("Reference image 0 defines the subject identity and silhouette. Preserve key shapes and proportions in every frame.");
  }

  if (input.avoid) parts.push("Avoid: " + input.avoid + ".");
  return parts.join(" ");
}

export function buildPuterClientRequest(input) {
  const dimensions = getOutputDimensions(input);
  return {
    status: "client_required",
    provider: "puter",
    prompt: buildPixelPrompt(input),
    frame_count: dimensions.frameCount,
    sheet_columns: dimensions.columns,
    sheet_rows: dimensions.rows,
    reference_used: Boolean(input.referenceImage),
  };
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

  const workersConfigured = isFrezenAiConfigured(env);
  const falConfigured = isFalAiConfigured(env);
  const configured = workersConfigured || falConfigured;
  const defaultProvider = getDefaultAiProvider(workersConfigured, falConfigured);
  return json({
    configured,
    default_provider: defaultProvider,
    model: defaultProvider === "fal" ? FAL_TEXT_ENDPOINT : IMAGE_MODEL,
    provider: defaultProvider,
    providers: {
      workers: {
        configured: workersConfigured,
        model: IMAGE_MODEL,
        daily_free_neurons: 10000,
        live_usage_available: false,
      },
      fal: {
        configured: falConfigured,
        model: FAL_TEXT_ENDPOINT,
        requires_paid_confirmation: true,
        price_tiers: FAL_PRICE_TIERS.map((tier) => ({
          max_dimension: tier.maxDimension,
          estimate_usd: tier.estimateUsd,
        })),
      },
    },
    output: "image/png",
    pixel_sizes: Array.from(ALLOWED_SIZES),
    categories: Array.from(ALLOWED_CATEGORIES),
    crop_stages: Array.from(ALLOWED_CROP_STAGES),
    backgrounds: Array.from(ALLOWED_BACKGROUNDS),
    outline: true,
    image_reference: true,
    sheet_modes: Array.from(ALLOWED_SHEET_MODES),
    animation_frame_counts: Array.from(ALLOWED_ANIMATION_FRAMES),
    custom_palette_categories: ["crop", "nature"],
    message: configured
      ? "Frezen Pixel Lab siap membuat asset."
      : "Pixel Lab belum memiliki provider AI yang aktif.",
  }, 200, requestId);
}

async function postFalGeneration(input, env, requestId) {
  const dimensions = getOutputDimensions(input);
  const { endpoint, body } = buildFalImageRequest(input, buildPixelPrompt(input));
  try {
    const response = await fetch("https://queue.fal.run/" + endpoint, {
      method: "POST",
      headers: {
        authorization: "Key " + env.FAL_KEY.trim(),
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || typeof result.request_id !== "string") {
      const upstreamMessage = String(result.detail || result.error || result.message || "Provider request failed").slice(0, 220);
      const authFailed = response.status === 401 || response.status === 403;
      const creditsExhausted = response.status === 402;
      const rateLimited = response.status === 429;
      const status = creditsExhausted ? 402 : (rateLimited ? 429 : 502);
      console.error("Frezen Pixel Lab fal.ai submission failed", {
        requestId,
        endpoint,
        upstreamStatus: response.status,
        upstreamMessage,
      });
      return json({
        error: creditsExhausted
          ? "AI_PROVIDER_CREDITS_EXHAUSTED"
          : (authFailed ? "AI_PROVIDER_AUTH_FAILED" : (rateLimited ? "AI_PROVIDER_RATE_LIMITED" : "AI_PROVIDER_SUBMIT_FAILED")),
        message: creditsExhausted
          ? "Saldo provider fal.ai tidak mencukupi untuk request ini."
          : (authFailed
            ? "Autentikasi fal.ai gagal. Minta pemilik akun memeriksa konfigurasi provider."
            : (rateLimited
              ? "fal.ai sedang membatasi request. Coba kembali nanti."
              : "Provider fal.ai tidak dapat menerima request. Coba lagi nanti.")),
      }, status, requestId);
    }

    if (typeof result.request_id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(result.request_id)) {
      return json({ error: "AI_PROVIDER_INVALID_JOB", message: "Provider mengembalikan ID pekerjaan yang tidak valid." }, 502, requestId);
    }

    return json({
      status: "queued",
      provider: "fal",
      provider_request_id: result.request_id,
      estimated_cost_usd: estimateFalCostUsd(input),
      frame_count: dimensions.frameCount,
      sheet_columns: dimensions.columns,
      sheet_rows: dimensions.rows,
      reference_used: Boolean(input.referenceImage),
      message: "Request dikirim ke fal.ai dan sedang diproses.",
    }, 202, requestId);
  } catch (error) {
    console.error("Frezen Pixel Lab fal.ai network failure", {
      requestId,
      endpoint,
      errorName: String(error?.name || "Error").slice(0, 80),
      errorMessage: String(error?.message || error).slice(0, 220),
    });
    return json({
      error: "AI_PROVIDER_UNAVAILABLE",
      message: "Provider fal.ai sementara tidak dapat dihubungi. Periksa koneksi provider lalu coba lagi.",
    }, 502, requestId);
  }
}

export async function getFrezenAiJobStatus(request, env) {
  const requestId = crypto.randomUUID();
  const access = await requireOwner(request, env, requestId);
  if (access instanceof Response) return access;
  if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED" }, 405, requestId);
  if (!isFalAiConfigured(env)) {
    return json({ error: "AI_PROVIDER_NOT_CONFIGURED", message: "Provider fal.ai belum diaktifkan." }, 503, requestId);
  }

  const providerRequestId = new URL(request.url).searchParams.get("request_id") || "";
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerRequestId)) {
    return json({ error: "INVALID_AI_JOB_ID" }, 400, requestId);
  }

  const jobUrl = FAL_QUEUE_JOB_BASE + "/" + providerRequestId;
  const headers = { authorization: "Key " + env.FAL_KEY.trim(), accept: "application/json" };
  try {
    const statusResponse = await fetch(jobUrl + "/status", { headers });
    const jobStatus = await statusResponse.json().catch(() => ({}));
    if (!statusResponse.ok) {
      return json({
        error: statusResponse.status === 404 ? "AI_JOB_NOT_FOUND" : "AI_PROVIDER_STATUS_FAILED",
        message: "Status pekerjaan fal.ai tidak dapat dibaca.",
      }, statusResponse.status === 404 ? 404 : 502, requestId);
    }
    if (jobStatus.status !== "COMPLETED") {
      return json({
        status: jobStatus.status || "IN_PROGRESS",
        queue_position: Number.isInteger(jobStatus.queue_position) ? jobStatus.queue_position : null,
      }, 200, requestId);
    }
    if (jobStatus.error || jobStatus.error_type) {
      console.error("Frezen Pixel Lab fal.ai generation failed", {
        requestId,
        providerRequestId,
        errorType: String(jobStatus.error_type || "ProviderError").slice(0, 80),
        errorMessage: String(jobStatus.error || "Generation failed").slice(0, 220),
      });
      return json({
        status: "failed",
        error: "AI_PROVIDER_GENERATION_FAILED",
        message: "fal.ai gagal menyelesaikan gambar. Periksa saldo atau status provider sebelum mengirim request baru.",
      }, 502, requestId);
    }

    const resultResponse = await fetch(jobUrl, { headers });
    const result = await resultResponse.json().catch(() => ({}));
    const image = result?.images?.[0]?.url;
    if (!resultResponse.ok || typeof image !== "string"
      || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)
      || image.length > 16_000_000) {
      console.error("Frezen Pixel Lab fal.ai returned an invalid image", {
        requestId,
        providerRequestId,
        upstreamStatus: resultResponse.status,
      });
      return json({
        status: "failed",
        error: "AI_INVALID_IMAGE_RESPONSE",
        message: "fal.ai tidak mengembalikan gambar dalam format yang dapat diproses.",
      }, 502, requestId);
    }

    return json({
      status: "completed",
      provider: "fal",
      model: "blackforestlabs/flux-3/klein",
      image,
      seed: Number.isSafeInteger(result.seed) ? result.seed : null,
    }, 200, requestId);
  } catch (error) {
    console.error("Frezen Pixel Lab fal.ai status failure", {
      requestId,
      providerRequestId,
      errorName: String(error?.name || "Error").slice(0, 80),
      errorMessage: String(error?.message || error).slice(0, 220),
    });
    return json({
      error: "AI_PROVIDER_STATUS_FAILED",
      message: "Koneksi ke status fal.ai gagal. Request mungkin masih diproses; jangan kirim ulang dulu.",
    }, 502, requestId);
  }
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
  const provider = body.provider === undefined ? "workers" : body.provider;
  if (provider !== "workers" && provider !== "fal" && provider !== "puter") {
    return json({ error: "INVALID_AI_PROVIDER" }, 400, requestId);
  }

  const input = normalized.input;
  if (provider === "puter") {
    if (body.confirmPuterUsage !== true) {
      return json({
        error: "PUTER_USAGE_CONFIRMATION_REQUIRED",
        message: "Persetujuan penggunaan akun Puter diperlukan sebelum prompt disiapkan.",
      }, 428, requestId);
    }
    return json(buildPuterClientRequest(input), 200, requestId);
  }

  if (provider === "fal") {
    if (!isFalAiConfigured(env)) {
      return json({
        error: "AI_PROVIDER_NOT_CONFIGURED",
        message: "Provider fal.ai belum diaktifkan pada environment ini.",
      }, 503, requestId);
    }
    if (body.confirmPaidUsage !== true) {
      return json({
        error: "PAID_USAGE_CONFIRMATION_REQUIRED",
        estimated_cost_usd: estimateFalCostUsd(input),
        message: "Konfirmasi penggunaan saldo berbayar diperlukan sebelum request fal.ai dikirim.",
      }, 428, requestId);
    }
    return postFalGeneration(input, env, requestId);
  }

  if (!isFrezenAiConfigured(env)) {
    return json({
      error: "AI_NOT_CONFIGURED",
      message: "Workers AI belum dikonfigurasi pada environment ini. Pilih provider fal.ai jika sudah diaktifkan.",
    }, 503, requestId);
  }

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
      primary_palette_color: input.primaryPaletteColor,
      secondary_palette_color: input.secondaryPaletteColor,
      seed: input.seed,
      crop_stage: input.cropStage,
      sheet_mode: input.sheetMode,
      frame_count: getOutputDimensions(input).frameCount,
      sheet_columns: getOutputDimensions(input).columns,
      sheet_rows: getOutputDimensions(input).rows,
      reference_used: Boolean(input.referenceImage),
      prompt,
    }, 200, requestId);
  } catch (error) {
    const dimensions = getOutputDimensions(input);
    const quotaExceeded = isWorkersAiQuotaExceeded(error);
    console.error("Frezen Pixel Lab image generation failed", {
      requestId,
      quotaExceeded,
      model: IMAGE_MODEL,
      sheetMode: input.sheetMode,
      category: input.category,
      width: dimensions.width,
      height: dimensions.height,
      frameCount: dimensions.frameCount,
      columns: dimensions.columns,
      rows: dimensions.rows,
      hasReferenceImage: Boolean(input.referenceImage),
      errorName: String(error?.name || "Error").slice(0, 80),
      errorMessage: String(error?.message || error).slice(0, 240),
      upstreamStatus: Number.isInteger(error?.status) ? error.status : null,
    });
    return json({
      error: quotaExceeded ? "AI_DAILY_QUOTA_EXCEEDED" : "AI_GENERATION_FAILED",
      message: quotaExceeded
        ? "Kuota gratis harian Workers AI sebesar 10.000 Neurons sudah habis. Pilih fal.ai jika provider tersebut telah diaktifkan, atau coba kembali setelah kuota harian direset."
        : "Workers AI gagal memproses gambar. Ini tidak berarti deskripsi asset kamu salah. Coba ulangi; bila tetap gagal, kirim Request ID ini agar error model dapat ditelusuri.",
    }, quotaExceeded ? 429 : 502, requestId);
  }
}
