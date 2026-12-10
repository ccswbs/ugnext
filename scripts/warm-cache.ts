/**
 * Post-deploy cache warmer.
 *
 * Reads the site's sitemap and requests every URL with low concurrency so that
 * Netlify renders and caches pages on demand without flooding the Drupal backend.
 *
 * Usage:
 *   bun run scripts/warm-cache.ts
 *   WARM_BASE_URL=https://example.netlify.app bun run scripts/warm-cache.ts
 *
 * All settings are environment variables (see CONFIG below). Defaults are deliberately gentle.
 */

const env = (name: string, fallback: string) => process.env[name]?.trim() || fallback;
const num = (name: string, fallback: number) => {
  const value = Number(env(name, String(fallback)));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

const CONFIG = {
  // Site to warm. Sitemap URLs are rewritten to this origin unless WARM_REWRITE_HOST=false.
  baseUrl: env("WARM_BASE_URL", "https://www.uoguelph.ca").replace(/\/+$/, ""),
  // Sitemap location. Defaults to <baseUrl>/sitemap.xml.
  sitemapUrl: env("WARM_SITEMAP_URL", ""),
  rewriteHost: env("WARM_REWRITE_HOST", "true") !== "false",
  // Number of requests in flight at once.
  concurrency: Math.max(1, Math.floor(num("WARM_CONCURRENCY", 3))),
  // Max requests started per second across all workers (0 = no cap).
  ratePerSecond: num("WARM_RATE_PER_SECOND", 2),
  // After every WARM_BATCH_SIZE requests, pause for WARM_BATCH_PAUSE_MS.
  batchSize: Math.max(1, Math.floor(num("WARM_BATCH_SIZE", 100))),
  batchPauseMs: num("WARM_BATCH_PAUSE_MS", 10_000),
  // Per-request timeout. Cold renders against a slow backend can take a while.
  timeoutMs: num("WARM_TIMEOUT_MS", 60_000),
  // Retries for 429/5xx/timeouts, with exponential backoff starting at WARM_RETRY_BASE_MS.
  retries: Math.floor(num("WARM_RETRIES", 2)),
  retryBaseMs: num("WARM_RETRY_BASE_MS", 5_000),
  // If this many requests fail in a row, back off for WARM_COOLDOWN_MS before continuing.
  failureStreakLimit: Math.max(1, Math.floor(num("WARM_FAILURE_STREAK", 5))),
  cooldownMs: num("WARM_COOLDOWN_MS", 60_000),
  // Stop after this many URLs (0 = all). Useful for testing.
  maxUrls: Math.floor(num("WARM_MAX_URLS", 0)),
  // Comma-separated paths or path prefixes to warm first, in order (e.g. "/,/programs,/admission").
  priorityPaths: env("WARM_PRIORITY_PATHS", "/")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean),
  // Fail the run (exit 1) if more than this fraction of URLs fail. 1 = never fail.
  maxFailureRatio: num("WARM_MAX_FAILURE_RATIO", 1),
  userAgent: env("WARM_USER_AGENT", "ugnext-cache-warmer/1.0"),
};

const isAzure = Boolean(process.env.TF_BUILD);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const warn = (message: string) =>
  console.warn(isAzure ? `##vso[task.logissue type=warning]${message}` : `WARN: ${message}`);

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "user-agent": CONFIG.userAgent },
    signal: AbortSignal.timeout(CONFIG.timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`GET ${url} returned ${response.status}`);
  }
  return response.text();
}

const decodeXml = (value: string) =>
  value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");

/** Collects page URLs from a sitemap, following sitemap index files. */
async function readSitemap(url: string, seen = new Set<string>()): Promise<string[]> {
  if (seen.has(url)) return [];
  seen.add(url);

  const xml = await fetchText(url);
  const locs = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decodeXml(m[1]));

  if (/<sitemapindex[\s>]/.test(xml)) {
    const nested = [];
    for (const loc of locs) nested.push(...(await readSitemap(toTarget(loc), seen)));
    return nested;
  }

  return locs;
}

/** Points a URL at the site being warmed (sitemap.ts hardcodes the production host). */
function toTarget(url: string): string {
  if (!CONFIG.rewriteHost) return url;
  const parsed = new URL(url, CONFIG.baseUrl);
  return CONFIG.baseUrl + parsed.pathname + parsed.search;
}

/** Priority paths first (in the order given), then shallower pages before deeper ones. */
function prioritize(urls: string[]): string[] {
  const rank = (url: string) => {
    const path = new URL(url).pathname.replace(/\/+$/, "") || "/";
    const index = CONFIG.priorityPaths.findIndex((p) => {
      const prefix = p.replace(/\/+$/, "") || "/";
      return prefix === "/" ? path === "/" : path === prefix || path.startsWith(prefix + "/");
    });
    const depth = path === "/" ? 0 : path.split("/").length - 1;
    return { index: index === -1 ? Number.MAX_SAFE_INTEGER : index, depth };
  };

  return urls
    .map((url, order) => ({ url, order, ...rank(url) }))
    .sort((a, b) => a.index - b.index || a.depth - b.depth || a.order - b.order)
    .map((entry) => entry.url);
}

type Result = { url: string; status: number | "error"; ms: number; cache?: string };

/** Shared limiter so the rate cap and cooldowns apply across all workers. */
let nextSlot = 0;
let pausedUntil = 0;
async function waitForSlot() {
  const interval = CONFIG.ratePerSecond > 0 ? 1000 / CONFIG.ratePerSecond : 0;
  const now = Date.now();
  const start = Math.max(now, nextSlot, pausedUntil);
  nextSlot = start + interval;
  if (start > now) await sleep(start - now);
}

async function warm(url: string): Promise<Result> {
  for (let attempt = 0; ; attempt++) {
    await waitForSlot();
    const started = Date.now();
    try {
      const response = await fetch(url, {
        // Don't follow redirects: the redirect itself is what gets cached for this URL.
        redirect: "manual",
        headers: { "user-agent": CONFIG.userAgent, accept: "text/html" },
        signal: AbortSignal.timeout(CONFIG.timeoutMs),
      });
      // Read the whole body so the response is fully rendered and stored.
      await response.arrayBuffer();
      const result: Result = {
        url,
        status: response.status,
        ms: Date.now() - started,
        cache: response.headers.get("cache-status") ?? response.headers.get("x-nextjs-cache") ?? undefined,
      };
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= CONFIG.retries) return result;
    } catch (error) {
      if (attempt >= CONFIG.retries) return { url, status: "error", ms: Date.now() - started };
    }
    await sleep(CONFIG.retryBaseMs * 2 ** attempt);
  }
}

async function main() {
  const sitemapUrl = CONFIG.sitemapUrl || `${CONFIG.baseUrl}/sitemap.xml`;
  console.log(`Reading sitemap ${sitemapUrl}`);

  const raw = await readSitemap(sitemapUrl);
  const unique = [...new Set([CONFIG.baseUrl + "/", ...raw.map(toTarget)])];
  let urls = prioritize(unique);
  if (CONFIG.maxUrls > 0) urls = urls.slice(0, CONFIG.maxUrls);

  console.log(
    `Warming ${urls.length} URLs on ${CONFIG.baseUrl} ` +
      `(concurrency ${CONFIG.concurrency}, ${CONFIG.ratePerSecond || "unlimited"} req/s, ` +
      `pause ${CONFIG.batchPauseMs}ms every ${CONFIG.batchSize})`
  );

  const results: Result[] = [];
  let cursor = 0;
  let failureStreak = 0;
  const startedAt = Date.now();

  const worker = async () => {
    while (cursor < urls.length) {
      const index = cursor++;

      // Pause between batches so the backend gets breathing room.
      if (index > 0 && index % CONFIG.batchSize === 0) {
        pausedUntil = Math.max(pausedUntil, Date.now() + CONFIG.batchPauseMs);
        const elapsed = Math.round((Date.now() - startedAt) / 1000);
        console.log(`-- ${index}/${urls.length} done in ${elapsed}s, pausing ${CONFIG.batchPauseMs}ms`);
      }

      const result = await warm(urls[index]);
      results.push(result);

      const ok = typeof result.status === "number" && result.status < 500 && result.status !== 429;
      console.log(`${ok ? "ok " : "ERR"} ${result.status} ${result.ms}ms ${result.cache ?? ""} ${result.url}`);

      if (ok) {
        failureStreak = 0;
      } else if (++failureStreak >= CONFIG.failureStreakLimit) {
        warn(`${failureStreak} failures in a row, cooling down for ${CONFIG.cooldownMs}ms`);
        pausedUntil = Math.max(pausedUntil, Date.now() + CONFIG.cooldownMs);
        failureStreak = 0;
      }
    }
  };

  await Promise.all(Array.from({ length: CONFIG.concurrency }, worker));

  const failed = results.filter((r) => r.status === "error" || r.status === 429 || (r.status as number) >= 500);
  const notFound = results.filter((r) => r.status === 404);
  const minutes = ((Date.now() - startedAt) / 60000).toFixed(1);

  console.log(
    `\nDone in ${minutes} min: ${results.length} requested, ${failed.length} failed, ${notFound.length} not found`
  );
  for (const r of failed) warn(`Failed to warm (${r.status}): ${r.url}`);
  for (const r of notFound) warn(`Sitemap URL returned 404: ${r.url}`);

  if (results.length > 0 && failed.length / results.length > CONFIG.maxFailureRatio) {
    console.error(`Failure ratio above ${CONFIG.maxFailureRatio}, marking run as failed`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Cache warming aborted:", error);
  process.exit(1);
});
