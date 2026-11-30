import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getClient, handleGraphQLError, query } from "@/lib/apollo";
import { cacheLife, cacheTag } from "next/cache";
import { getEntityCacheTag } from "@/lib/cache-tags";
import { ProcessedWidget, WidgetProcessor } from "@/data/drupal/widgets";
import type { BasicPageFragment, BasicPagePathsQueryVariables } from "@/lib/graphql/types";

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
  }
`);

export type ProcessedBasicPage = Omit<BasicPageFragment, "widgets" | "heroWidgets"> & {
  heroWidgets: ProcessedWidget[];
  widgets: ProcessedWidget[];
};

/**
 * Cache tag shared by every basic page entry, used for data that spans all basic pages (e.g. the list of paths).
 */
export const BASIC_PAGE_LIST_CACHE_TAG = "NodePage";

/**
 * Fetches and processes the content of a basic page by its UUID.
 *
 * The result is cached and tagged with the node's typename and id (e.g. `NodePage-123`), so revalidating that tag
 * refreshes this page. In draft mode the cache is bypassed and the latest revision is fetched on every request.
 */
export async function getPageContent(id: string): Promise<ProcessedBasicPage | null> {
  "use cache";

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

  if (error) {
    console.error(`GraphQL Error: failed to retrieve content for basic page ${id}:\n\t${error}\n`);
    return null;
  }

  if (!data?.nodePage) {
    return null;
  }

  cacheTag(getEntityCacheTag(data.nodePage.__typename, data.nodePage.id));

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
  };
}

/**
 * Returns the paths of every published basic page. Used to prerender pages and build the sitemap.
 */
export async function getAllBasicPagePaths() {
  "use cache";
  cacheLife("hours");
  cacheTag(BASIC_PAGE_LIST_CACHE_TAG);

  const client = getClient();

  const pathQuery = gql(/* gql */ `
    query BasicPagePaths($cursor: Cursor) {
      nodePages(after: $cursor, first: 100) {
        nodes {
          __typename
          id
          status
          path
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `);

  let cursor: string | null = "";
  let hasNextPage = true;
  const paths: string[] = [];

  while (hasNextPage) {
    const variables: BasicPagePathsQueryVariables = { cursor };
    const { data, error } = await client.query({
      query: pathQuery,
      variables,
    });

    if (error) {
      handleGraphQLError(error);
    }

    if (!data) {
      return paths;
    }

    if (!data.nodePages.nodes.length) {
      return paths;
    }

    const currentPaths = data.nodePages.nodes
      .filter((page) => page.status)
      .map((page) => page.path)
      .filter((path) => typeof path === "string");

    paths.push(...currentPaths);

    cursor = data.nodePages.pageInfo.endCursor;
    hasNextPage = data.nodePages.pageInfo.hasNextPage;
  }

  return paths;
}
