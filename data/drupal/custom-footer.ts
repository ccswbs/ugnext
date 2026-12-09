import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getClient, handleGraphQLError, query } from "@/lib/apollo";
import { ProcessedWidget, WidgetProcessor } from "@/data/drupal/widgets";
import { CustomFooterFragment } from "@/lib/graphql/types";
import { cacheLife, cacheTag } from "next/cache";
import { ContentNode, type ContentNodeClass } from "@/data/drupal/nodes/content-node";

export const CUSTOM_FOOTER_FRAGMENT = gql(/* gql */ `
  fragment CustomFooter on NodeCustomFooter {
    __typename
    id
    status
    title
    body {
      processed
    }
    footerLogo {
      ...Image
    }
    widgets {
      ...GeneralText
      ...Links
      ...MediaText
      ...Section
      ...Block
    }
  }
`);

export type ProcessedCustomFooter = Omit<CustomFooterFragment, "widgets"> & {
  widgets: ProcessedWidget[];
  /** Cache tags for other content the footer's widgets show, e.g. featured news articles. */
  relatedCacheTags: string[];
};

/**
 * Custom footers (`NodeCustomFooter`). They have no page of their own. A page shows the footer its primary navigation
 * names, or else the footer matching the page's tags and units.
 */
export class CustomFooterNode extends ContentNode {
  static readonly typename = "NodeCustomFooter";

  /**
   * Fetches and processes a custom footer by its node id, without caching. In draft mode, fetches the latest revision
   * and includes unpublished footers.
   */
  static async load(id: string): Promise<ProcessedCustomFooter | null> {
    const showUnpublished = await showUnpublishedContent();

    const { data, error } = await query({
      query: gql(/* gql */ `
        query CustomFooterContent($id: ID!, $revision: ID = "current") {
          nodeCustomFooter(id: $id, revision: $revision) {
            ...CustomFooter
          }
        }
      `),
      variables: {
        id: id,
        revision: showUnpublished ? "latest" : "current",
      },
    });

    if (error) {
      handleGraphQLError(error);
    }

    if (!data?.nodeCustomFooter) {
      return null;
    }

    if (data.nodeCustomFooter.status === false && !showUnpublished) {
      return null;
    }

    const processor = new WidgetProcessor();
    const widgets = await processor.processWidgets(data.nodeCustomFooter.widgets ?? []);

    return {
      ...data.nodeCustomFooter,
      widgets,
      relatedCacheTags: [...processor.cacheTags],
    };
  }

  /**
   * Cached `load`, tagged with the footer's cache tags (e.g. `NodeCustomFooter-758`). In draft mode the cache is
   * bypassed. A page rendering the footer picks up these tags too.
   */
  static async fetch(id: string): Promise<ProcessedCustomFooter | null> {
    "use cache";

    const footer = await CustomFooterNode.load(id);

    if (!footer) {
      // Covers missing footers, unpublished footers and Drupal errors. Keep these briefly so a footer that is
      // published or recovers shows up soon, even without a revalidation.
      cacheTag(ContentNode.getEntityCacheTag(CustomFooterNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...CustomFooterNode.getCacheTags(footer));
    return footer;
  }

  /**
   * The cached footer matching any of the given tag or unit term ids, or `null` if none match.
   */
  static async find({ tags = [], units = [] }: { tags?: string[]; units?: string[] }) {
    if (tags.length === 0 && units.length === 0) {
      return null;
    }

    const normalize = (ids: string[]) => [...new Set(ids)].sort();
    return findCustomFooter(normalize(tags), normalize(units));
  }

  /**
   * The footer's own tag (e.g. `NodeCustomFooter-758`), plus tags for other content its widgets show.
   */
  static getCacheTags(footer: ProcessedCustomFooter) {
    return [ContentNode.getEntityCacheTag(footer.__typename, footer.id), ...footer.relatedCacheTags];
  }

  /**
   * The footer's own tag and the `NodeCustomFooter` list tag, plus a scoped tag for each tag and unit it is assigned
   * (e.g. `NodeCustomFooter:TermUnit-12`), so pages that look up a footer by those terms pick up the change.
   */
  static async getRevalidationTags(id: string) {
    const tags = ContentNode.baseRevalidationTags(CustomFooterNode.typename, id);
    const { data, error } = await getClient().query({
      query: gql(/* gql */ `
        query CustomFooterRevalidationTerms($id: ID!) {
          nodeCustomFooter(id: $id) {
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
      `),
      variables: { id },
    });

    if (error) {
      console.error(`GraphQL Error: failed to retrieve terms for custom footer ${id}:\n\t${error}\n`);
    }

    const terms = (data?.nodeCustomFooter?.tags ?? []).filter((term) => "id" in term);
    return [...tags, ...ContentNode.termTags(terms, CustomFooterNode.typename)];
  }
}

CustomFooterNode satisfies ContentNodeClass<ProcessedCustomFooter>;

/**
 * Looks up the id of the first footer assigned any of the given tag or unit term ids, without caching.
 */
async function getCustomFooterID(tags: string[], units: string[]) {
  const showUnpublished = await showUnpublishedContent();

  if (tags.length === 0 && units.length === 0) {
    return null;
  }

  const { data, error } = await query({
    query: gql(/* gql */ `
      query GetCustomFooterID($tags: [String], $units: [String], $status: Boolean) {
        customFooterByUnitOrTag(filter: { tag: $tags, unit: $units, status: $status }) {
          results {
            ... on NodeCustomFooter {
              id
            }
          }
        }
      }
    `),
    variables: {
      tags: tags ?? null,
      units: units ?? null,
      status: showUnpublished ? null : true,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  const result = data?.customFooterByUnitOrTag?.results?.[0];

  if (result?.__typename !== "NodeCustomFooter") {
    return null;
  }

  return result.id;
}

/**
 * Cached footer lookup by terms, for `CustomFooterNode.find`. Expects sorted, de-duplicated ids so equal filters share
 * a cache entry.
 *
 * Tagged with a scoped tag per term (e.g. `NodeCustomFooter:TermUnit-12`), so assigning a footer to one of these terms,
 * or saving a footer that already has one, refreshes the lookup. Also carries the matched footer's tags through
 * `fetch`.
 */
async function findCustomFooter(tags: string[], units: string[]) {
  "use cache";

  cacheTag(
    ...ContentNode.termTags(
      [...tags.map((id) => ({ __typename: "TermTag", id })), ...units.map((id) => ({ __typename: "TermUnit", id }))],
      CustomFooterNode.typename
    )
  );

  const id = await getCustomFooterID(tags, units);
  return id ? CustomFooterNode.fetch(id) : null;
}
