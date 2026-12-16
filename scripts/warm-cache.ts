/**
 * Post-deploy cache warmer.
 *
 * Reads the sitemap and requests every URL a few at a time so Netlify renders and
 * caches pages on demand without flooding the Drupal backend.
 *
 * Usage:
 *   WARM_BASE_URL=https://example.netlify.app WARM_MAX_URLS=20 bun run scripts/warm-cache.ts
 */
import { XML } from "bun";

const num = (name: string, fallback: number) => Number(process.env[name] || fallback);

const BASE_URL = (process.env.WARM_BASE_URL || "https://ugnext.netlify.app").replace(/\/+$/, "");
const SITEMAP_URL = process.env.WARM_SITEMAP_URL || `${BASE_URL}/sitemap-next.xml`;
const CONCURRENCY = num("WARM_CONCURRENCY", 2);
const DELAY_MS = num("WARM_DELAY_MS", 1_000); // Pause after each request, per worker
const TIMEOUT_MS = num("WARM_TIMEOUT_MS", 60_000);
const RETRIES = num("WARM_RETRIES", 2); // Retries on 429/5xx/timeout, with 5s, 10s, ... backoff
const MAX_URLS = num("WARM_MAX_URLS", 0); // 0 = all

const headers = { "user-agent": "ugnext-cache-warmer/1.0" };

const warn = (message: string) =>
  console.warn(process.env.TF_BUILD ? `##vso[task.logissue type=warning]${message}` : `WARN: ${message}`);

/** Points a URL at the site being warmed (sitemap.ts hardcodes the production host). */
const toTarget = (url: string) => {
  const { pathname, search } = new URL(url.trim(), BASE_URL);
  return BASE_URL + pathname + search;
};

type Entry = { loc: string };
type Sitemap = { urlset?: { url?: Entry | Entry[] }; sitemapindex?: { sitemap?: Entry | Entry[] } };
const locs = (entries: Entry | Entry[] = []) => [entries].flat().map((entry) => toTarget(entry.loc));

/** Collects page URLs from a sitemap, following sitemap index files. */
async function readSitemap(url: string): Promise<string[]> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);

  const sitemap = XML.parse(await response.text()) as Sitemap;
  if (!sitemap.sitemapindex) return locs(sitemap.urlset?.url);

  const nested = await Promise.all(locs(sitemap.sitemapindex.sitemap).map(readSitemap));
  return nested.flat();
}

/** Requests a URL, retrying on 429/5xx/network errors. Returns the final status. */
async function warm(url: string): Promise<number | "error"> {
  for (let attempt = 0; ; attempt++) {
    let status: number | "error" = "error";
    try {
      // Don't follow redirects: the redirect itself is what gets cached for this URL.
      const response = await fetch(url, { redirect: "manual", headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
      await response.arrayBuffer(); // Read the full body so the page is fully rendered and cached.
      status = response.status;
    } catch {}

    const retryable = status === "error" || status === 429 || status >= 500;
    if (!retryable || attempt >= RETRIES) return status;
    await Bun.sleep(5_000 * 2 ** attempt);
  }
}

console.log(`Reading sitemap ${SITEMAP_URL}`);
const sitemapUrls = await readSitemap(SITEMAP_URL);
const urls = [...new Set([`${BASE_URL}/`, ...sitemapUrls])].slice(0, MAX_URLS || undefined);
console.log(`Warming ${urls.length} URLs on ${BASE_URL} (concurrency ${CONCURRENCY}, ${DELAY_MS}ms delay)`);

const startedAt = Date.now();
const failed: string[] = [];
let next = 0;

async function worker() {
  while (next < urls.length) {
    const index = next++;
    const url = urls[index];
    const started = Date.now();
    const status = await warm(url);
    if (status === "error" || status >= 400) failed.push(`${status} ${url}`);
    console.log(`[${index + 1}/${urls.length}] ${status} ${Date.now() - started}ms ${url}`);
    await Bun.sleep(DELAY_MS);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);
console.log(`\nDone in ${minutes} min: ${urls.length} requested, ${failed.length} failed`);
failed.forEach((entry) => warn(`Failed to warm: ${entry}`));
