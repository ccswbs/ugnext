import { loadRoute } from "@/data/drupal/route";
import { getContentNode } from "@/data/drupal/nodes";
import type { NodeUnion } from "@/lib/graphql/schema-types";
import { ContentNode } from "@/data/drupal/nodes/content-node";

/**
 * Every node type. Used when a path no longer resolves (e.g. its node was deleted) and the node's type is unknown.
 */
const NODE_TYPENAMES = [
  "NodeArticle",
  "NodeCallToAction",
  "NodeCareer",
  "NodeCourse",
  "NodeCustomFooter",
  "NodeEmployer",
  "NodeEvent",
  "NodeGraduateProgramVariant",
  "NodeNews",
  "NodePage",
  "NodeProfile",
  "NodeProgram",
  "NodeSpotlight",
  "NodeTestimonial",
  "NodeUndergraduateDegree",
  "NodeUndergraduateProgram",
  "NodeUndergraduateRequirement",
  "NodeUserDocumentation",
] as const satisfies readonly NodeUnion["__typename"][];

/**
 * Works out which cache tags to revalidate when Drupal reports that the content at a path changed.
 *
 * Looks the path up with the uncached `loadRoute`, then asks the node's class for its revalidation tags, which uses a
 * small uncached query, so both see the current data.
 *
 * For a node, this includes its own tag (e.g. `NodeNews-123`) and its type's list tag (e.g. `NodeNews`), which covers
 * lists that a new or unpublished node could join or leave. For types whose lists are filtered by taxonomy, it also
 * includes the node's current terms (e.g. `TermNewsCategory-12`), so filtered lists the node now belongs to are
 * refreshed. Lists the node used to belong to are refreshed through the node's own tag, since cached lists are tagged
 * with every node they contain.
 *
 * If the path no longer resolves (e.g. the node was deleted), the node is unknown, so the list tag of every node type
 * is returned. Caches rendered on the path itself are refreshed by revalidating the path. If the lookup fails, no
 * extra tags are returned.
 */
export async function getCacheTagsToRevalidate(path: string): Promise<string[]> {
  let route: Awaited<ReturnType<typeof loadRoute>>;

  try {
    route = await loadRoute(path);
  } catch (error) {
    console.error(`GraphQL Error: failed to retrieve cache tags for ${path}:\n\t${error}\n`);
    return [];
  }

  if (!route) {
    return [...NODE_TYPENAMES];
  }

  // Redirects have no entity tags. The path itself is still revalidated.
  if (route.__typename !== "RouteInternal" || !route.entity || !("id" in route.entity)) {
    return [];
  }

  const { __typename: typename, id } = route.entity;
  const node = getContentNode(typename);

  // Types without a node class (including terms) get their own tag and their type's list tag.
  if (!node) {
    return [ContentNode.getEntityCacheTag(typename, id), typename];
  }

  return node.getRevalidationTags(id);
}
