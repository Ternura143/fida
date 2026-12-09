/**
 * /Users/slimshi/VSCode/Tencent/fishing-game/fida/deploy_china_slimshi/cloudflare_cache_worker_slimshi.js
 * 
 * Drop-in Cloudflare Worker script. 
 * Accelerates static WebGL/font/image assets from Cloudflare edge cache in HK/SG/LAX,
 * while forwarding /api/* with zero caching to the Vercel + Neon origin.
 */

const VERCEL_ORIGIN = "https://your-project.vercel.app"; // Replace with your Vercel project URL or Vercel CNAME

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    // 1. API Route - No Caching, Proxy Directly to Origin
    if (path.startsWith("/api/")) {
      const apiRequest = new Request(VERCEL_ORIGIN + url.pathname + url.search, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        redirect: "manual",
      });
      // Ensure we don't cache API responses
      const response = await fetch(apiRequest);
      const newResponse = new Response(response.body, response);
      newResponse.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
      return newResponse;
    }

    // 2. Static Assets Route - Aggressive Edge Caching
    const cache = caches.default;
    let response = await cache.match(request);

    if (!response) {
      // Fetch from origin if not in cache
      const staticRequest = new Request(VERCEL_ORIGIN + url.pathname + url.search, request);
      response = await fetch(staticRequest);

      // Clone response to modify headers before caching
      response = new Response(response.body, response);

      if (response.status === 200) {
        // Apply immutable cache to assets
        if (
          path.endsWith(".woff2") || 
          path.endsWith(".glb") || 
          path.endsWith(".jpg") || 
          path.endsWith(".png") ||
          path.endsWith(".css") ||
          path.endsWith(".js")
        ) {
          // Bypass sw_slimshi.js from aggressive caching
          if (!path.endsWith("sw_slimshi.js")) {
            response.headers.set("Cache-Control", "public, max-age=31536000, immutable");
            ctx.waitUntil(cache.put(request, response.clone()));
          } else {
            response.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
          }
        }
      }
    }

    return response;
  }
};
