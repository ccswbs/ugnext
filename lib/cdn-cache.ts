import { draftMode } from "next/headers";

/** Next.js's draft mode cookie. Responses vary by it so drafts and published results never share a CDN entry. */
const DRAFT_MODE_COOKIE = "__prerender_bypass";

/**
 * Headers that let Netlify's CDN cache an API response, so repeat requests are served without invoking a function.
 *
 * - `tags` go in `Netlify-Cache-Tag`. Use the same tags as the cached data function behind the route: on Netlify,
 *   `revalidateTag` purges CDN entries with matching tags, so `/api/revalidate` clears these too.
 * - `varyQuery` lists the query parameters that change the response. Others are ignored, so they can't be used to
 *   bypass the cache.
 * - In draft mode the response may include unpublished content, so it's marked `no-store` and never cached.
 *
 * Browsers always revalidate (`max-age=0`). `Netlify-CDN-Cache-Control` applies to the CDN only and is removed before
 * the response reaches the browser.
 */
export async function getCdnCacheHeaders({
  tags,
  varyQuery,
  maxAge = 86400,
}: {
  tags: string[];
  varyQuery: string[];
  /** Seconds the CDN keeps the response. Long by default, since revalidation purges it by tag. */
  maxAge?: number;
}): Promise<Record<string, string>> {
  const { isEnabled: isDraftMode } = await draftMode();

  if (isDraftMode) {
    return { "Cache-Control": "private, no-store" };
  }

  return {
    "Cache-Control": "public, max-age=0, must-revalidate",
    "Netlify-CDN-Cache-Control": `public, durable, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}`,
    "Netlify-Vary": `query=${varyQuery.join("|")},cookie=${DRAFT_MODE_COOKIE}`,
    "Netlify-Cache-Tag": [...new Set(tags)].join(","),
  };
}
