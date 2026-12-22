import entry from "./entry.js";
import { requirePrivateAccess } from "./security/private-access.js";
import { safelinkuDashboardStatus, listDashboardCheckpoints, createDashboardCheckpoint, deleteDashboardCheckpoint, testDashboardSafeLinkU } from "./safelinku-dashboard-admin.js";
import { syncKeySystemConfig, getPublicServiceConfig, startPublicFlow, getPublicFlow, launchPublicFlow, verifyPublicCheckpoint, publicGetKeyPage } from "./key-system-runtime.js";
import { getCanonicalDashboardState, reconcileDashboardState } from "./dashboard-state.js";
import { keyControlOptions, createKeyFolder, listKeys, createKey } from "./key-control.js";
import { deleteKey, cleanupExpiredKeys } from "./key-lifecycle.js";
import { persistKeySecret, revealKeySecret } from "./key-secret.js";
import { listAllHwid } from "./hwid-admin.js";
import { cleanupHwidV2 } from "./security/runtime-hwid.js";
import { deliverScriptByKey, deliverScriptFileByKey, buildLoaderSource } from "./script-loader.js";
import { buildCompactLoaderSource, buildRuntimeLoaderSource } from "./short-loader.js";
import { getFrezenAiStatus, getFrezenAiJobStatus, postFrezenAiGenerate } from "./frezen-ai.js";

const NO_STORE = { "cache-control": "no-store" };
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", ...NO_STORE };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const text = (body, status = 200, requestId = "") => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", ...NO_STORE, "x-frezen-request-id": requestId } });

async function asset(request, env, pathname) {
  if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") return new Response("UI assets are not configured", { status: 503, headers: { ...NO_STORE, "content-type": "text/plain; charset=utf-8" } });
  const url = new URL(request.url);
  url.pathname = pathname;
  const response = await env.ASSETS.fetch(new Request(url, request));
  if (pathname.endsWith(".html")) {
    const headers = new Headers(response.headers);
    headers.set("cache-control", "no-store, max-age=0");
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return asset(request, env, "/index.html");
    }

    if (request.method === "GET" && (url.pathname === "/ai" || url.pathname === "/ai/")) {
      const aiRequestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, aiRequestId);
      if (access instanceof Response) {
        if (access.status === 401) {
          return new Response(null, { status: 302, headers: { location: "/login?next=%2Fai", ...NO_STORE } });
        }
        return access;
      }
      if (String(access.role ?? "").trim().toUpperCase() !== "OWNER") {
        return new Response(
          '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akses dibatasi — Frezen</title><body style="font:16px system-ui;background:#08070d;color:#eee;padding:3rem;max-width:42rem;margin:auto"><h1>Akses Frezen Pixel Lab dibatasi</h1><p>Pixel Lab hanya tersedia untuk akun Owner.</p><a style="color:#c4a5fd" href="/dashboard/">Kembali ke Frezen Script</a></body></html>',
          { status: 403, headers: { "content-type": "text/html; charset=utf-8", ...NO_STORE } },
        );
      }
      return asset(request, env, "/ai.html");
    }

    if (url.pathname === "/api/v1/ai/status") return getFrezenAiStatus(request, env);
    if (url.pathname === "/api/v1/ai/generate") return postFrezenAiGenerate(request, env);
    if (url.pathname === "/api/v1/ai/job") return getFrezenAiJobStatus(request, env);

    const scriptFileMatch = url.pathname.match(/^\/files\/([^/]+)\.lua\/?$/i);
    if (scriptFileMatch) return deliverScriptFileByKey(request, env, crypto.randomUUID(), decodeURIComponent(scriptFileMatch[1]));

    const scriptLoaderMatch = url.pathname.match(/^\/loader\/([^/]+)\/?$/);
    if (scriptLoaderMatch) {
      const scriptId = decodeURIComponent(scriptLoaderMatch[1]);
      if (url.searchParams.get("bootstrap") === "1") {
        if (request.method !== "GET") return text("METHOD_NOT_ALLOWED", 405, crypto.randomUUID());
        const key = url.searchParams.get("key")?.trim() ?? "";
        if (!key || key.length > 512 || key === "PASTE YOUR KEY HERE") return text("INVALID_KEY", 403, crypto.randomUUID());
        return text(buildRuntimeLoaderSource(request, scriptId, key), 200, crypto.randomUUID());
      }
      return deliverScriptByKey(request, env, crypto.randomUUID(), scriptId);
    }

    const compactLoaderMatch = url.pathname.match(/^\/compact-loader\/([^/]+)\/?$/);
    if (compactLoaderMatch) {
      if (request.method !== "GET") return text("METHOD_NOT_ALLOWED", 405, crypto.randomUUID());
      return text(buildCompactLoaderSource(request, decodeURIComponent(compactLoaderMatch[1])), 200, crypto.randomUUID());
    }

    if (url.pathname === "/api/v1/safelinku/status") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return safelinkuDashboardStatus(env);
    }

    if (url.pathname === "/api/v1/safelinku/checkpoints") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return listDashboardCheckpoints(env, access);
    }

    if (request.method === "POST" && url.pathname === "/api/v1/safelinku/checkpoints/create") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      return createDashboardCheckpoint(request, env, access);
    }

    const checkpointDeleteMatch = url.pathname.match(/^\/api\/v1\/safelinku\/checkpoints\/([^/]+)$/);
    if (checkpointDeleteMatch) {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "DELETE") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return deleteDashboardCheckpoint(env, access, decodeURIComponent(checkpointDeleteMatch[1]));
    }

    if (request.method === "POST" && url.pathname === "/api/v1/safelinku/test-connection") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      return testDashboardSafeLinkU(env);
    }

    if (url.pathname === "/api/v1/dashboard/state") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      const result = await getCanonicalDashboardState(env, access);
      result.headers.set("x-request-id", requestId);
      return result;
    }

    if (request.method === "POST" && url.pathname === "/api/v1/key-system/sync") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      return reconcileDashboardState(request, env, access);
    }

    if (url.pathname === "/api/v1/key-control/options") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return keyControlOptions(env, requestId, access);
    }

    if (url.pathname === "/api/v1/key-control/folders") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return createKeyFolder(request, env, requestId, access);
    }

    if (url.pathname === "/api/v1/key-control/keys") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method === "GET") {
        await cleanupExpiredKeys(env, access.user_id);
        return listKeys(request, env, requestId, access);
      }
      if (request.method === "POST") {
        const response = await createKey(request, env, requestId, access);
        if (!response.ok || response.status < 200 || response.status >= 300) return response;
        try {
          const payload = await response.clone().json();
          if (payload?.key?.id && payload?.license_key) await persistKeySecret(env, payload.key.id, payload.license_key);
        } catch (error) { console.error('key secret persistence skipped', { requestId, message: String(error?.message || error) }); }
        return response;
      }
      return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
    }

    const keySecretMatch = url.pathname.match(/^\/api\/v1\/key-control\/keys\/([^/]+)\/secret$/);
    if (keySecretMatch) {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      try {
        const result = await revealKeySecret(env, decodeURIComponent(keySecretMatch[1]), access.user_id);
        if (!result.ok) {
          const status = result.error === "KEY_NOT_FOUND" ? 404 : result.error === "KEY_SECRET_NOT_CONFIGURED" ? 409 : result.error === "KEY_SECRET_UNAVAILABLE" ? 409 : result.error === "DATABASE_UNAVAILABLE" ? 503 : 503;
          return json({ error: result.error, request_id: requestId }, status);
        }
        return json({ key: result.plaintext, request_id: requestId }, 200);
      } catch (error) {
        console.error('key secret route failed', { requestId, message: String(error?.message || error) });
        return json({ error: "KEY_SECRET_UNAVAILABLE", request_id: requestId }, 503);
      }
    }

    const keyDeleteMatch = url.pathname.match(/^\/api\/v1\/key-control\/keys\/([^/]+)$/);
    if (keyDeleteMatch) {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "DELETE") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return deleteKey(request, env, requestId, access, decodeURIComponent(keyDeleteMatch[1]));
    }

    if (url.pathname === "/api/v1/hwid/all") {
      const requestId = crypto.randomUUID();
      const access = await requirePrivateAccess(request, env, requestId);
      if (access instanceof Response) return access;
      if (request.method !== "GET") return json({ error: "METHOD_NOT_ALLOWED", request_id: requestId }, 405);
      return listAllHwid(env, requestId, access);
    }

    if (request.method === "GET" && url.pathname === "/api/v1/get-key/checkpoint/callback") {
      const token = url.searchParams.get("token") || "";
      return verifyPublicCheckpoint(env, token);
    }
    const publicServiceConfig = url.pathname.match(/^\/api\/v1\/get-key\/service\/([^/]+)$/);
    if (request.method === "GET" && publicServiceConfig) return getPublicServiceConfig(env, decodeURIComponent(publicServiceConfig[1]));
    if (request.method === "POST" && url.pathname === "/api/v1/get-key/flow/start") {
      let body = {};
      try { body = await request.clone().json(); } catch {}
      const slug = url.searchParams.get("slug") || body?.slug || "";
      return startPublicFlow(request, env, slug);
    }
    const publicFlowMatch = url.pathname.match(/^\/api\/v1\/get-key\/flow\/([^/]+)$/);
    if (request.method === "GET" && publicFlowMatch) return getPublicFlow(env, decodeURIComponent(publicFlowMatch[1]));
    const publicFlowLaunchMatch = url.pathname.match(/^\/api\/v1\/get-key\/flow\/([^/]+)\/launch$/);
    if (request.method === "GET" && publicFlowLaunchMatch) return launchPublicFlow(request, env, decodeURIComponent(publicFlowLaunchMatch[1]));
    const publicGetKeyMatch = url.pathname.match(/^\/get-key\/([^/]+)\/?$/);
    if (request.method === "GET" && publicGetKeyMatch) return publicGetKeyPage(env, request, decodeURIComponent(publicGetKeyMatch[1]));

    if (request.method === "GET") {
      if (url.pathname === "/setup/owner" || url.pathname === "/setup/owner/") return asset(request, env, "/setup-owner.html");
      if (url.pathname === "/login" || url.pathname === "/login/") return asset(request, env, "/login.html");
      if (url.pathname === "/dashboard" || url.pathname === "/dashboard/") return asset(request, env, "/dashboard/index.html");
      if (url.pathname === "/api/v1/setup/owner") return new Response(null, { status: 302, headers: { location: "/setup/owner", ...NO_STORE } });
      if (url.pathname === "/api/v1/auth/login") return new Response(null, { status: 302, headers: { location: "/login", ...NO_STORE } });
      if (url.pathname === "/api/v1/dashboard") return new Response(null, { status: 302, headers: { location: "/dashboard/", ...NO_STORE } });
    }

    return entry.fetch(request, env, ctx);
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(Promise.all([cleanupExpiredKeys(env), cleanupHwidV2(env)]));
  },
};