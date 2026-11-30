/**
 * Builds the cache tag for a Drupal entity, e.g. `NodePage-123`.
 *
 * Use this with `cacheTag()` inside a `"use cache"` scope, and pass the same tag to `/api/revalidate?tags=` to refresh
 * every cache entry that rendered the entity.
 */
export function getEntityCacheTag(typename: string, id: string | number) {
  return `${typename}-${id}`;
}
