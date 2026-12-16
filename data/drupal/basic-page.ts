import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getClient, handleGraphQLError, query } from "@/lib/apollo";
import { cacheLife, cacheTag } from "next/cache";
import { ProcessedWidget, WidgetProcessor } from "@/data/drupal/widgets";
import { ContentNode, type Breadcrumb, type PageNodeClass } from "@/data/drupal/nodes/content-node";
import { getRouteBreadcrumbs } from "@/data/drupal/route";
import type { BasicPageFragment } from "@/lib/graphql/types";

export const BASIC_PAGE_MINIMAL_FRAGMENT = gql(/* gql */ `
  fragment BasicPageMinimal on NodePage {
    status
    id
    title
    path
  }
`);

export const BASIC_PAGE_FRAGMENT = gql(/* gql */ `
  fragment BasicPage on NodePage {
    status
    id
    title
    path
    primaryNavigation {
      ...Navigation
    }
    image {
      ...Image
    }
    heroWidgets {
      ...ModalVideo
      ...GraduateProgramSummary
    }
    widgets {
      __typename
      ...Accordion
      ...Block
      ...GeneralText
      ...Links
      ...MediaText
      ...NewsSearch
      ...FeaturedNews
      ...Tabs
      ...Statistics
      ...TestimonialSlider
      ...Story
      ...ImageOverlay
      ...Section
      ...ProfileBlock
    }
    tags {
      ...Tag
      ...Unit
    }
    metatag {
      __typename
      ...MetaProperty
    }
    ogImage: image {
      image {
        alt
        variations(styles: OPENGRAPH_IMAGE) {
          url
        }
      }
    }
  }
`);

export type ProcessedBasicPage = Omit<BasicPageFragment, "widgets" | "heroWidgets"> & {
  heroWidgets: ProcessedWidget[];
  widgets: ProcessedWidget[];
  /** Cache tags for other content the page's widgets show, e.g. featured news articles. */
  relatedCacheTags: string[];
};

/**
 * Basic pages (`NodePage`).
 */
export class BasicPageNode extends ContentNode {
  static readonly typename = "NodePage";

  /**
   * Fetches and processes a basic page by its node id, without caching. In draft mode, fetches the latest revision and
   * includes unpublished pages.
   */
  static async load(id: string): Promise<ProcessedBasicPage | null> {
    const showUnpublished = await showUnpublishedContent();

    const { data, error } = await query({
      query: gql(/* gql */ `
        query BasicPageContent($id: ID!, $revision: ID = "current") {
          nodePage(id: $id, revision: $revision) {
            ...BasicPage
          }
        }
      `),
      variables: {
        id: id,
        revision: showUnpublished ? "latest" : "current",
      },
    });

    // Throw rather than return null: a null result 404s the page, and a cached 404 would replace a good page whenever Drupal is unavailable.
    if (error) {
      console.error(`GraphQL Error: failed to retrieve content for basic page ${id}:\n\t${error}\n`);
      handleGraphQLError(error);
    }

    if (!data?.nodePage) {
      return null;
    }

    if (!data.nodePage.status && !showUnpublished) {
      return null;
    }

    const processor = new WidgetProcessor();
    const processedHeroWidgets = await processor.processWidgets(data.nodePage.heroWidgets ?? []);
    const processedWidgets = await processor.processWidgets(data.nodePage.widgets ?? []);

    return {
      ...data.nodePage,
      heroWidgets: processedHeroWidgets,
      widgets: processedWidgets,
      relatedCacheTags: [...processor.cacheTags],
    };
  }

  /**
   * Cached `load`, tagged with the page's cache tags (e.g. `NodePage-123`). In draft mode the cache is bypassed.
   */
  static async fetch(id: string): Promise<ProcessedBasicPage | null> {
    "use cache";

    const page = await BasicPageNode.load(id);

    if (!page) {
      // Covers missing pages, unpublished pages and Drupal errors. Keep these briefly so a page that is published
      // or recovers shows up soon, even without a revalidation.
      cacheTag(ContentNode.getEntityCacheTag(BasicPageNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...BasicPageNode.getCacheTags(page));
    return page;
  }

  /**
   * The page's own tag (e.g. `NodePage-123`), plus tags for other content its widgets show (e.g. `NodeNews-456` for a
   * featured article), so the page refreshes when that content changes.
   */
  static getCacheTags(page: ProcessedBasicPage) {
    return [
      ContentNode.getEntityCacheTag(page.__typename, page.id),
      ...ContentNode.primaryNavigationTags(page.primaryNavigation),
      ...page.relatedCacheTags,
    ];
  }

  /**
   * Menu-based breadcrumbs for the page, within its primary navigation.
   */
  static async getBreadcrumbs(page: ProcessedBasicPage): Promise<Breadcrumb[]> {
    if (!page.path) {
      return [];
    }

    const breadcrumbs = await getRouteBreadcrumbs(page.path, page.primaryNavigation?.menuName ?? undefined, page);
    return (breadcrumbs ?? []).map((breadcrumb) => ({ title: breadcrumb.title ?? "", url: breadcrumb.url }));
  }

  /**
   * The page's own tag and the `NodePage` list tag. No lists filter basic pages by term, so no query is needed.
   * Related content tags are left out: a change to this page doesn't affect the content it features.
   */
  static async getRevalidationTags(id: string) {
    return ContentNode.baseRevalidationTags(BasicPageNode.typename, id);
  }

  static getMetadata(page: ProcessedBasicPage) {
    const ogImage = page.ogImage?.image?.variations?.[0];

    return ContentNode.buildMetadata({
      title: page.title,
      metatags: page.metatag,
      image: ogImage ? { url: ogImage.url, alt: page.ogImage?.image?.alt } : null,
    });
  }

  /**
   * Paths of every published basic page, cached for days and tagged `NodePagePaths`.
   */
  static async getAllPaths() {
    "use cache";
    cacheLife("days");
    cacheTag(`${BasicPageNode.typename}-Paths`);

    const client = getClient();
    const pathQuery = gql(/* gql */ `
      query BasicPagePaths($page: Int!) {
        content(filter: { type: "page", status: true }, page: $page, pageSize: 100) {
          pageInfo {
            total
          }
          results {
            __typename
            ... on NodePage {
              path
            }
          }
        }
      }
    `);

    return ContentNode.collectPaths(async (page) => {
      const { data, error } = await client.query({ query: pathQuery, variables: { page } });

      if (error) {
        handleGraphQLError(error);
      }

      const content = data?.content;
      if (!content) {
        return null;
      }

      return {
        total: content.pageInfo.total,
        paths: content.results
          .map((node) => (node.__typename === "NodePage" ? node.path : null))
          .filter((path): path is string => typeof path === "string"),
      };
    });
  }
}

BasicPageNode satisfies PageNodeClass<ProcessedBasicPage>;
