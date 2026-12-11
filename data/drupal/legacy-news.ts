import { gql } from "@/lib/graphql";
import { getClient, handleGraphQLError } from "@/lib/apollo";
import type { LegacyNewsFragment, LegacyNewsWithoutBodyFragment } from "@/lib/graphql/types";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { cacheLife, cacheTag } from "next/cache";
import { ContentNode, type PageNodeClass } from "@/data/drupal/nodes/content-node";

/** The OVC primary navigation, shown on every legacy news page. */
export const OVC_PRIMARY_NAVIGATION_ID = "520";

/** The OVC custom footer, shown on every legacy news page. */
export const OVC_CUSTOM_FOOTER_ID = "758";

export const LEGACY_NEWS_FRAGMENT = gql(/* gql */ `
  fragment LegacyNews on NodeArticle {
    __typename
    id
    title
    status
    path
    doNotDisplayImage
    created {
      time
      timestamp
    }
    body {
      processed
    }
    newsCategory {
      ...NewsCategory
    }
    heroImage {
      ...Image
    }
    metatag {
      __typename
      ...MetaProperty
    }
  }
`);

export const LEGACY_NEWS_WITHOUT_BODY_FRAGMENT = gql(/* gql */ `
  fragment LegacyNewsWithoutBody on NodeArticle {
    __typename
    id
    title
    created {
      time
      timestamp
    }
    newsCategory {
      ...NewsCategory
    }
    heroImage {
      ...Image
    }
  }
`);

export type LegacyNewsWithoutBody = LegacyNewsWithoutBodyFragment;

export const LEGACY_NEWS_PAGE_SIZES = [5, 10, 20, 25, 50];

/**
 * Legacy OVC news articles (`NodeArticle`), shown at `/ovc/news/node/<id>` and listed on the OVC news hub.
 */
export class LegacyNewsNode extends ContentNode {
  static readonly typename = "NodeArticle";

  /**
   * Fetches an article by its node id, without caching. In draft mode, fetches the latest revision and includes
   * unpublished articles.
   */
  static async load(id: string): Promise<LegacyNewsFragment | null> {
    const showUnpublished = await showUnpublishedContent();

    const { data, error } = await getClient().query({
      query: gql(/* gql */ `
        query GetLegacyNewsArticle($id: ID = "", $revision: ID = "current") {
          nodeArticle(id: $id, revision: $revision) {
            ...LegacyNews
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

    if (!data?.nodeArticle) {
      return null;
    }

    if (!data.nodeArticle.status && !showUnpublished) {
      return null;
    }

    return data.nodeArticle;
  }

  /**
   * Cached `load`, tagged with the article's tag (e.g. `NodeArticle-123`). In draft mode the cache is bypassed.
   */
  static async fetch(id: string): Promise<LegacyNewsFragment | null> {
    "use cache";

    const article = await LegacyNewsNode.load(id);

    if (!article) {
      // Covers missing articles, unpublished articles and Drupal errors. Keep these briefly so an article that is
      // published or recovers shows up soon, even without a revalidation.
      cacheTag(ContentNode.getEntityCacheTag(LegacyNewsNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...LegacyNewsNode.getCacheTags(article));
    return article;
  }

  /**
   * A cached page of published articles, newest first, for the OVC news hub.
   *
   * @throws If `page` is negative or `pageSize` isn't one of `LEGACY_NEWS_PAGE_SIZES`.
   */
  static async search({ page = 0, pageSize = 20 }: { page?: number; pageSize?: number }) {
    if (!Number.isInteger(page) || page < 0) {
      throw new Error(`Page number must be an integer greater than or equal to 0.`);
    }

    if (!LEGACY_NEWS_PAGE_SIZES.includes(pageSize)) {
      throw new Error(`Page size must be one of ${LEGACY_NEWS_PAGE_SIZES.join(", ")}.`);
    }

    return searchLegacyNews(page, pageSize);
  }

  /**
   * The cache tags of a page of articles: the `NodeArticle` list tag, so any article change refreshes it, and each
   * result's own tag. The cached search carries these, and `/api/ovc/news/get-news-articles` sends them to the CDN so
   * `revalidateTag` purges both.
   */
  static getSearchCacheTags(results: readonly { __typename: string; id: string }[]) {
    return [
      LegacyNewsNode.typename,
      ...results.map((result) => ContentNode.getEntityCacheTag(result.__typename, result.id)),
    ];
  }

  /**
   * The article's own tag, e.g. `NodeArticle-123`. Pages showing it also carry the OVC primary navigation's tag.
   */
  static getCacheTags(article: LegacyNewsFragment) {
    return [ContentNode.getEntityCacheTag(article.__typename, article.id)];
  }

  /**
   * The article's own tag and the `NodeArticle` list tag, which refreshes the hub's lists. Lists aren't filtered by
   * term, so no query is needed.
   */
  static async getRevalidationTags(id: string) {
    return ContentNode.baseRevalidationTags(LegacyNewsNode.typename, id);
  }

  /**
   * Page metadata from the article's title and Drupal metatags.
   */
  static getMetadata(article: LegacyNewsFragment) {
    return ContentNode.buildMetadata({ title: article.title, metatags: article.metatag });
  }

  /**
   * Paths of every published article, at `/ovc/news/node/<id>` rather than their Drupal path.
   */
  static async getAllPaths() {
    "use cache";
    cacheLife("days");
    cacheTag(`${LegacyNewsNode.typename}-Paths`);

    const client = getClient();
    const pathQuery = gql(/* gql */ `
      query LegacyNewsIDs($page: Int!) {
        content(filter: { type: "article", status: true }, page: $page, pageSize: 100) {
          pageInfo {
            total
          }
          results {
            __typename
            ... on NodeArticle {
              id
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
          .filter((node) => node.__typename === "NodeArticle")
          .map((node) => `/ovc/news/node/${node.id}`),
      };
    });
  }
}

LegacyNewsNode satisfies PageNodeClass<LegacyNewsFragment>;

/**
 * Cached page of articles for `LegacyNewsNode.search`. Tagged with the `NodeArticle` list tag, so any article change
 * refreshes it, and each result's own tag.
 */
async function searchLegacyNews(page: number, pageSize: number) {
  "use cache";

  cacheTag(LegacyNewsNode.typename);

  const { data, error } = await getClient().query({
    query: gql(/* gql */ `
      query GetLegacyNewsArticles($page: Int = 0, $pageSize: Int = 20) {
        legacyNews(page: $page, pageSize: $pageSize) {
          results {
            ...LegacyNewsWithoutBody
          }
          pageInfo {
            total
          }
        }
      }
    `),
    variables: {
      page,
      pageSize,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data?.legacyNews) {
    return { results: [], total: 0, totalPages: 0 };
  }

  const results = data.legacyNews.results as LegacyNewsWithoutBody[];
  cacheTag(...LegacyNewsNode.getSearchCacheTags(results));

  return {
    results,
    total: data.legacyNews.pageInfo.total,
    totalPages: Math.ceil(data.legacyNews.pageInfo.total / pageSize),
  };
}
