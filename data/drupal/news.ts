import { gql } from "@/lib/graphql";
import { getClient, handleGraphQLError } from "@/lib/apollo";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import type { NewsFragment, NewsWithoutContentFragment } from "@/lib/graphql/types";
import { ProcessedWidget, WidgetProcessor } from "@/data/drupal/widgets";
import { cacheLife, cacheTag } from "next/cache";
import { ContentNode, type Breadcrumb, type PageNodeClass } from "@/data/drupal/nodes/content-node";

export const NEWS_WITHOUT_CONTENT = gql(/* gql */ `
  fragment NewsWithoutContent on NodeNews {
    id
    title
    path
    status
    unit {
      ...Unit
    }
    category {
      ...NewsCategory
    }
    externalLink {
      url
      title
    }
    hero {
      attribution {
        url
        title
      }
      image {
        alt
        url
        width
        height
        variations(styles: [FOCAL_POINT600X400, FOCAL_POINT900X506]) {
          url
          width
          height
        }
      }
    }
    externallyLinked
    leadParagraph
  }
`);

export const NEWS_FRAGMENT = gql(/* gql */ `
  fragment News on NodeNews {
    ...NewsWithoutContent
    datePublished {
      time
    }
    dateUpdated {
      time
    }
    author
    heroDescription
    primaryNavigation {
      ...Navigation
      ... on TermPrimaryNavigation {
        name
        menuName
        customFooter {
          id
          title
        }
        homePage {
          url
          title
        }
        newsHomePage {
          url
          title
        }
        newsDirectoryPage {
          url
          title
        }
      }
    }
    tags {
      ...Tag
    }
    doNotDisplayImage
    metatag {
      __typename
      ...MetaProperty
    }
    ogImage: hero {
      image {
        alt
        variations(styles: OPENGRAPH_IMAGE) {
          url
        }
      }
    }
    widgets {
      __typename
      ...GeneralText
      ...MediaText
      ...Block
      ...RelatedContent
      ...ButtonSection
    }
  }
`);

export function getNewsBreadcrumb(article: NewsFragment) {
  const values = {
    unitHome: {
      url: "",
      title: "",
    },
    newsHome: {
      url: "",
      title: "",
    },
    directory: {
      url: "",
      title: "",
    },
  };

  if (!article.primaryNavigation) {
    return values;
  }

  if (article.primaryNavigation.menuName === "no-menu") {
    values.unitHome.url = "/news";
    values.unitHome.title = "News";
    values.directory.url = "/news/directory";
    values.directory.title = "News Directory";
    return values;
  }

  // Get primary Navigation homepage
  if (article.primaryNavigation.homePage?.url) {
    values.unitHome.url = article.primaryNavigation.homePage.url;
    values.unitHome.title = article.primaryNavigation.homePage.title ?? "";
  }

  if (article.primaryNavigation.newsHomePage?.url) {
    values.newsHome.url = article.primaryNavigation.newsHomePage.url;
    values.newsHome.title = article.primaryNavigation.newsHomePage.title ?? `${article.primaryNavigation.name} News`;
  }

  if (article.primaryNavigation.newsDirectoryPage?.url) {
    values.directory.url = article.primaryNavigation.newsDirectoryPage.url;
    values.directory.title =
      article.primaryNavigation.newsDirectoryPage.title ?? `${article.primaryNavigation.name} News Directory`;
  }

  return values;
}

export type FullNewsArticle = Omit<NewsFragment, "widgets"> & {
  unitHome: {
    url: string;
    title: string;
  };
  newsHome: {
    url: string;
    title: string;
  };
  directory: {
    url: string;
    title: string;
  };
  widgets: ProcessedWidget[];
  /** Cache tags for other content the article's widgets show. */
  relatedCacheTags: string[];
};

export const NEWS_PAGE_SIZES = [5, 10, 20, 25, 50];

export type NewsSearchOptions = {
  query?: string;
  page: number;
  pageSize: number;
  units?: string[];
  categories?: string[];
  tags?: string[];
  /**
   * In draft mode, swap each result for its latest revision, which takes one request per result. Defaults to true.
   * Pass false when only some results will be shown, and call `NewsNode.getLatestRevisions` on those.
   */
  latestRevisions?: boolean;
};

/**
 * Sorts and removes duplicates so equivalent filters share one cache entry.
 */
function normalizeFilter(ids?: string[]) {
  return [...new Set(ids ?? [])].sort();
}

/**
 * News articles (`NodeNews`).
 */
export class NewsNode extends ContentNode {
  static readonly typename = "NodeNews";

  /**
   * Fetches and processes a news article by its node id, without caching. In draft mode, fetches the latest revision
   * and includes unpublished articles.
   */
  static async load(id: string): Promise<FullNewsArticle | null> {
    const showUnpublished = await showUnpublishedContent();
    const client = getClient();

    const { data, error } = await client.query({
      query: gql(/* gql */ `
        query GetNewsArticle($id: ID = "", $revision: ID = "current") {
          nodeNews(id: $id, revision: $revision) {
            ...News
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
      console.error(`GraphQL Error: failed to retrieve content for news article ${id}:\n\t${error}\n`);
      handleGraphQLError(error);
    }

    if (!data?.nodeNews) {
      return null;
    }

    if (!data.nodeNews.status && !showUnpublished) {
      return null;
    }

    const { unitHome, newsHome, directory } = getNewsBreadcrumb(data.nodeNews);
    const processor = new WidgetProcessor();

    return {
      ...(data.nodeNews as NewsFragment),
      unitHome: unitHome,
      newsHome: newsHome,
      directory: directory,
      widgets: await processor.processWidgets(data.nodeNews.widgets ?? []),
      relatedCacheTags: [...processor.cacheTags],
    } as FullNewsArticle;
  }

  /**
   * Cached `load`, tagged with the article's cache tags (e.g. `NodeNews-123`). In draft mode the cache is bypassed.
   */
  static async fetch(id: string): Promise<FullNewsArticle | null> {
    "use cache";

    const article = await NewsNode.load(id);

    if (!article) {
      // Covers missing articles, unpublished articles and Drupal errors. Keep these briefly so an article that is
      // published or recovers shows up soon, even without a revalidation.
      cacheTag(ContentNode.getEntityCacheTag(NewsNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...NewsNode.getCacheTags(article));
    return article;
  }

  /**
   * The article's own tag (e.g. `NodeNews-123`), plus tags for other content its widgets show.
   */
  static getCacheTags(article: FullNewsArticle) {
    return [
      ContentNode.getEntityCacheTag(article.__typename, article.id),
      ...ContentNode.primaryNavigationTags(article.primaryNavigation),
      ...article.relatedCacheTags,
    ];
  }

  /**
   * Unit home, news home and news directory, from the article's primary navigation. Empty entries are left out.
   */
  static async getBreadcrumbs(article: FullNewsArticle): Promise<Breadcrumb[]> {
    return [article.unitHome, article.newsHome, article.directory].filter((breadcrumb) => breadcrumb.title);
  }

  /**
   * The article's own tag, the `NodeNews` list tag, and the tags of its current units, categories and tags, so
   * searches filtered by any of them are refreshed. Queries only the terms.
   */
  static async getRevalidationTags(id: string) {
    const tags = ContentNode.baseRevalidationTags(NewsNode.typename, id);
    const { data, error } = await getClient().query({
      query: gql(/* gql */ `
        query NewsRevalidationTerms($id: ID!) {
          nodeNews(id: $id) {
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
      `),
      variables: { id },
    });

    if (error) {
      console.error(`GraphQL Error: failed to retrieve terms for news article ${id}:\n\t${error}\n`);
    }

    if (!data?.nodeNews) {
      return tags;
    }

    const { unit, category, tags: terms } = data.nodeNews;
    return [...tags, ...ContentNode.termTags([...unit, ...(category ?? []), ...(terms ?? [])])];
  }

  static getMetadata(article: FullNewsArticle) {
    const ogImage = article.ogImage?.image?.variations?.[0];

    return ContentNode.buildMetadata({
      title: article.title,
      metatags: article.metatag,
      image: ogImage ? { url: ogImage.url, alt: article.ogImage?.image?.alt } : null,
    });
  }

  /**
   * Paths of every published news article, cached for days and tagged `NodeNewsPaths`.
   */
  static async getAllPaths() {
    "use cache";
    cacheLife("days");
    cacheTag(`${NewsNode.typename}-Paths`);

    const client = getClient();
    const pathQuery = gql(/* gql */ `
      query NewsPaths($page: Int!) {
        content(filter: { type: "news", status: true }, page: $page, pageSize: 100) {
          pageInfo {
            total
          }
          results {
            __typename
            ... on NodeNews {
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
          .map((node) => (node.__typename === "NodeNews" ? node.path : null))
          .filter((path): path is string => typeof path === "string"),
      };
    });
  }

  /**
   * Searches news articles, filtered by units, categories and tags.
   *
   * Results are cached and tagged so they refresh when matching articles change:
   * - Each unit, category and tag in the filter (e.g. `TermNewsCategory-12`), which an article's revalidation tags
   *   include, so a new or changed article refreshes every search filtered by one of its terms.
   * - Each article in the results (e.g. `NodeNews-123`), so edits to a listed article show up.
   * - `NodeNews` when there are no term filters, since any article could appear in those results.
   */
  static async search(options: NewsSearchOptions) {
    return searchNews({
      query: options.query?.trim() ?? "",
      page: options.page ?? 0,
      pageSize: options.pageSize ?? 20,
      units: normalizeFilter(options.units),
      categories: normalizeFilter(options.categories),
      tags: normalizeFilter(options.tags),
      latestRevisions: options.latestRevisions ?? true,
    });
  }

  /**
   * Swaps each search result for its latest revision. The search index only holds the current revision, so draft
   * mode uses this to show unpublished changes. Makes one request per article, uncached.
   */
  static async getLatestRevisions(articles: NewsWithoutContentFragment[]) {
    const client = getClient();
    const latestRevisionQuery = gql(/* gql */ `
      query LatestRevisionNews($id: ID!) {
        nodeNews(id: $id, revision: "latest") {
          ...NewsWithoutContent
        }
      }
    `);

    return Promise.all(
      articles.map(async (article) => {
        const { data } = await client.query({
          query: latestRevisionQuery,
          variables: { id: article.id },
        });

        if (!data || !data.nodeNews) {
          console.warn(
            `Failed to fetch latest revision for news article ${article.id}, falling back to original result`
          );
          return article;
        }

        return data.nodeNews as NewsWithoutContentFragment;
      })
    );
  }

  /**
   * The cache tags of a search: a tag per unit, category and tag term filtered by (or the `NodeNews` list tag with no
   * filters), plus each result's own tag. The cached search carries these, and `/api/news/get-news` sends them to the
   * CDN so `revalidateTag` purges both.
   */
  static getSearchCacheTags(
    options: Pick<NewsSearchOptions, "units" | "categories" | "tags">,
    results: readonly { __typename: string; id: string }[]
  ) {
    const termTags = [
      ...(options.units ?? []).map((id) => ContentNode.getEntityCacheTag("TermUnit", id)),
      ...(options.categories ?? []).map((id) => ContentNode.getEntityCacheTag("TermNewsCategory", id)),
      ...(options.tags ?? []).map((id) => ContentNode.getEntityCacheTag("TermTag", id)),
    ];

    return [
      ...(termTags.length > 0 ? termTags : [NewsNode.typename]),
      ...results.map((result) => ContentNode.getEntityCacheTag(result.__typename, result.id)),
    ];
  }

  /**
   * Every news category, sorted by title. Cached and tagged with the `TermNewsCategory` list tag.
   */
  static async getCategories() {
    "use cache";
    cacheTag("TermNewsCategory");

    const client = getClient();

    const { data, error } = await client.query({
      query: gql(/* gql */ `
        query GetAllNewsCategories {
          termNewsCategories(first: 100, sortKey: TITLE) {
            nodes {
              ...NewsCategory
            }
          }
        }
      `),
    });

    if (error) {
      console.error(`GraphQL Error: failed to retrieve news categories:\n\t${error}\n`);
      return [];
    }

    if (!data) {
      return [];
    }

    if (!data.termNewsCategories) {
      return [];
    }

    return data.termNewsCategories.nodes;
  }
}

NewsNode satisfies PageNodeClass<FullNewsArticle>;

/**
 * Cached search behind `NewsNode.search`.
 * We split the function into two parts as "use cache" builds its cache key from the arguments, which are not normalized.
 * This would mean that arguments sorted differently e.g.
 * categories: ["123", "456"] vs. categories: ["456", "123"] would result in different cache keys,
 * even though the search results would be the same.
 */
async function searchNews(options: NewsSearchOptions) {
  "use cache";

  const { query, page = 0, pageSize = 20, units, categories, tags, latestRevisions = true } = options;

  // Filter tags now, so even an invalid or failed search refreshes when the filters' content changes.
  cacheTag(...NewsNode.getSearchCacheTags({ units, categories, tags }, []));

  if (!NEWS_PAGE_SIZES.includes(pageSize)) {
    console.error(`Invalid page size: ${pageSize}. Valid page sizes are: ${NEWS_PAGE_SIZES.join(", ")}`);

    return {
      results: [],
      totalPages: 0,
      total: 0,
    };
  }

  const client = getClient();
  const showUnpublished = await showUnpublishedContent();

  const { data, error } = await client.query({
    query: gql(/* gql */ `
      query NewsSearch(
        $page: Int
        $pageSize: Int
        $units: [String]
        $categories: [String]
        $tags: [String]
        $query: String
        $status: Boolean
      ) {
        newsSearch(
          page: $page
          pageSize: $pageSize
          filter: { units: $units, categories: $categories, tags: $tags, query: $query, status: $status }
        ) {
          results {
            ...NewsWithoutContent
          }
          pageInfo {
            pageSize
            total
          }
        }
      }
    `),
    variables: {
      page: page,
      pageSize: pageSize,
      units: units ?? [],
      categories: categories ?? [],
      tags: tags ?? [],
      query: query ?? "",
      status: showUnpublished ? null : true,
    },
  });

  if (error || !data || !data.newsSearch) {
    console.error(`GraphQL Error: failed to retrieve news articles:\n\t${error}\n`);
    // Keep failed lookups only briefly so a Drupal outage doesn't leave empty results cached.
    cacheLife("seconds");
    return {
      results: [],
      totalPages: 0,
      total: 0,
    };
  }

  let results = data.newsSearch.results as NewsWithoutContentFragment[];

  if (showUnpublished && latestRevisions) {
    // The search database only indexes the current revision of a node, so map each result to its latest revision.
    // This takes a request per result, but only happens in draft mode or on the dev server.
    results = await NewsNode.getLatestRevisions(results);
  }

  if (results.length > 0) {
    cacheTag(...NewsNode.getSearchCacheTags({ units, categories, tags }, results));
  }

  return {
    results: results,
    totalPages: Math.ceil(data.newsSearch.pageInfo.total / options.pageSize),
    total: data.newsSearch.pageInfo.total,
  };
}
