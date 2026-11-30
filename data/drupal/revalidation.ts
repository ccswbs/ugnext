import { gql } from "@/lib/graphql";
import { getClient } from "@/lib/apollo";
import { getEntityCacheTag } from "@/lib/cache-tags";
import type { NodeUnion } from "@/lib/graphql/schema-types";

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

const CACHE_TAGS_FOR_NODE_QUERY = gql(/* gql */ `
  query CacheTagsForNode($path: String!) {
    route(path: $path) {
      __typename
      ... on RouteInternal {
        entity {
          __typename
          ... on NodeInterface {
            id
          }
          ... on NodePage {
            tags {
              __typename
              ... on TermTag {
                id
              }
              ... on TermUnit {
                id
              }
            }
          }
          ... on NodeNews {
            unit {
              __typename
              id
            }
            category {
              __typename
              id
            }
            tags {
              __typename
              ... on TermTag {
                id
              }
              ... on TermUnit {
                id
              }
            }
          }
        }
      }
    }
  }
`);

/**
 * Works out which cache tags to revalidate when Drupal reports that the content at a path changed.
 *
 * Looks the path up in Drupal directly rather than through the cached `getRoute`, so it sees the current data.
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
  const { data, error } = await getClient().query({
    query: CACHE_TAGS_FOR_NODE_QUERY,
    variables: { path },
  });

  if (error) {
    console.error(`GraphQL Error: failed to retrieve cache tags for ${path}:\n\t${error}\n`);
  }

  if (!data?.route) {
    return error ? [] : [...NODE_TYPENAMES];
  }

  const entity = data.route.__typename === "RouteInternal" ? data.route.entity : null;

  // Redirects and non-node entities (e.g. taxonomy terms) have no node tags. The path itself is still revalidated.
  if (!entity || !("id" in entity) || !entity.id) {
    return [];
  }

  const tags = new Set<string>([getEntityCacheTag(entity.__typename, entity.id), entity.__typename]);
  const terms: { __typename: string; id?: string }[] = [];

  switch (entity.__typename) {
    case "NodePage":
      terms.push(...(entity.tags ?? []));
      break;
    case "NodeNews":
      terms.push(...entity.unit, ...(entity.category ?? []), ...(entity.tags ?? []));
      break;
  }

  for (const term of terms) {
    if (term.id) {
      tags.add(getEntityCacheTag(term.__typename, term.id));
    }
  }

  return [...tags];
}
