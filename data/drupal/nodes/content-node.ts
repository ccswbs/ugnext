import type { Metadata } from "next";
import { gql } from "@/lib/graphql";

/**
 * Drupal metatag fields, spread into each node type's fragment for `getMetadata`.
 */
export const METATAGS_PROPERTY_FRAGMENT = gql(/* gql */ `
  fragment MetaProperty on MetaTagProperty {
    __typename
    attributes {
      property
      content
    }
  }
`);

/**
 * One breadcrumb link. A breadcrumb without a url is shown as plain text.
 */
export type Breadcrumb = {
  title: string;
  url?: string | null;
};

/**
 * Fields every content node's data has.
 */
export type ContentNodeData = {
  __typename: string;
  id: string;
  title: string;
  path?: string | null;
  status: boolean;
};

/**
 * The static side of a content node class, e.g. `CustomFooterNode`. Covers every node type, including ones that are
 * only shown inside other pages. Node types with their own page implement `PageNodeClass` instead.
 *
 * TypeScript has no `abstract static`, so each subclass checks itself against this with
 * `CustomFooterNode satisfies ContentNodeClass<ProcessedCustomFooter>;`. A missing or mistyped method is then a type
 * error.
 */
export interface ContentNodeClass<TData extends ContentNodeData> {
  /** The node's GraphQL typename, e.g. `NodePage`. Also used as the cache tag for lists of this type. */
  readonly typename: TData["__typename"];

  /** Fetches and processes the node from Drupal without caching. Used by `fetch` and by revalidation. */
  load(id: string): Promise<TData | null>;

  /** Cached `load`, tagged with `getCacheTags`. Use this when rendering. */
  fetch(id: string): Promise<TData | null>;

  /** The cache tags this node's own cache entries carry, e.g. `NodeNews-123`. */
  getCacheTags(data: TData): string[];

  /**
   * The tags to revalidate when Drupal reports the node with this id changed: its own tag, its type's list tag, and
   * the tags of any terms that lists of this type filter by.
   *
   * Uncached, so it sees the node's current terms. Types with terms run a small query for just those, rather than a
   * full `load`.
   */
  getRevalidationTags(id: string): Promise<string[]>;
}

/**
 * The static side of a node type with its own page, e.g. `BasicPageNode`. Checked with
 * `BasicPageNode satisfies PageNodeClass<ProcessedBasicPage>;`.
 */
export interface PageNodeClass<TData extends ContentNodeData> extends ContentNodeClass<TData> {
  /** The node's breadcrumbs, not including the home link. Types without breadcrumbs return an empty list. */
  getBreadcrumbs(data: TData): Promise<Breadcrumb[]>;

  /** Page metadata for this node. */
  getMetadata(data: TData): Metadata;

  /** Paths of every published node of this type. Used by the sitemap and generateStaticParams. */
  getAllPaths(): Promise<string[]>;
}

type MetaTag = {
  __typename: string;
  attributes?: { property?: string | null; content?: string | null };
};

type PagedPaths = {
  nodes: { status: boolean; path?: string | null }[];
  pageInfo: { hasNextPage: boolean; endCursor?: string | null };
};

/**
 * Base class for Drupal content node types, holding helpers the subclasses share.
 *
 * Subclasses implement `ContentNodeClass` as static methods. A `"use cache"` static method can't use `this` (the class
 * isn't serializable), so subclasses call their own and shared methods by class name, e.g. `BasicPageNode.load(id)`.
 * Cached methods return plain data, never class instances.
 */
export abstract class ContentNode {
  /**
   * The cache tag for a Drupal entity, e.g. `NodePage-123`.
   *
   * Use it with `cacheTag()` inside a `"use cache"` scope, and pass the same tag to `/api/revalidate?tags=` to
   * refresh every cache entry that rendered the entity.
   */
  static getEntityCacheTag(typename: string, id: string | number) {
    return `${typename}-${id}`;
  }

  /**
   * Cache tags for taxonomy terms, e.g. `TermUnit-12`. Terms without an id are skipped.
   *
   * With a `scope`, the tags are limited to one node type's lookups, e.g. `NodeCustomFooter:TermUnit-12`. Use a scope
   * when the entries depending on the terms are whole pages, so that saving an unrelated node with the same term (say,
   * a news article in that unit) doesn't refresh them.
   */
  static termTags(terms: readonly { __typename: string; id?: string | null }[], scope?: string) {
    return terms
      .filter((term) => term.id)
      .map((term) => ContentNode.getEntityCacheTag(term.__typename, term.id as string))
      .map((tag) => (scope ? `${scope}:${tag}` : tag));
  }

  /**
   * Builds page metadata from a node's title, its Drupal metatags (`og:title`, `og:description`), and an optional
   * Open Graph image.
   */
  static buildMetadata({
    title,
    metatags,
    image,
  }: {
    title: string;
    metatags?: readonly MetaTag[] | null;
    image?: { url: string; alt?: string | null } | null;
  }): Metadata {
    const metadata: Metadata = { title };

    for (const metatag of metatags ?? []) {
      if (metatag.__typename !== "MetaTagProperty" || !metatag.attributes?.content) {
        continue;
      }

      if (metatag.attributes.property === "og:title") {
        metadata.title = metatag.attributes.content;
      }

      if (metatag.attributes.property === "og:description") {
        metadata.description = metatag.attributes.content;
      }
    }

    if (image?.url) {
      const images = [{ url: image.url, alt: image.alt ?? "", width: 1200, height: 630 }];
      metadata.openGraph = { images };
      metadata.twitter = { images };
    }

    return metadata;
  }

  /**
   * Default for types without breadcrumbs. Subclasses with breadcrumbs override it.
   */
  static async getBreadcrumbs(_data: unknown): Promise<Breadcrumb[]> {
    return [];
  }

  /**
   * Cache tag for the primary navigation a node belongs to (e.g. `TermPrimaryNavigation-5`), so revalidating the
   * primary navigation refreshes every node that uses it. Empty if the node has none.
   */
  static primaryNavigationTags(primaryNavigation?: { __typename: string; id: string } | null) {
    return primaryNavigation ? [ContentNode.getEntityCacheTag(primaryNavigation.__typename, primaryNavigation.id)] : [];
  }

  /**
   * The revalidation tags every node has: its own tag (e.g. `NodeNews-123`) and its type's list tag (e.g. `NodeNews`).
   */
  static baseRevalidationTags(typename: string, id: string) {
    return [ContentNode.getEntityCacheTag(typename, id), typename];
  }

  /**
   * Walks a paginated Drupal connection and returns the paths of its published nodes.
   *
   * @param fetchPage Fetches one page of nodes after `cursor`.
   */
  static async collectPaths(fetchPage: (cursor: string | null) => Promise<PagedPaths | null>) {
    const paths: string[] = [];
    let cursor: string | null = "";
    let hasNextPage = true;

    while (hasNextPage) {
      const page: PagedPaths | null = await fetchPage(cursor);

      if (!page || page.nodes.length === 0) {
        break;
      }

      for (const node of page.nodes) {
        if (node.status && typeof node.path === "string") {
          paths.push(node.path);
        }
      }

      cursor = page.pageInfo.endCursor ?? null;
      hasNextPage = page.pageInfo.hasNextPage;
    }

    return paths;
  }

  /**
   * Fetches all pages of a `content` view query in parallel, returning the paths of published nodes.
   *
   * @param fetchPage Fetches one 0-indexed page of up to 100 items, returning `total` and extracted paths.
   */
  static async collectViewPaths(
    fetchPage: (page: number) => Promise<{ total: number; paths: string[] } | null>,
    concurrency = 8
  ) {
    const first = await fetchPage(0);
    if (!first || first.total === 0) {
      return first?.paths ?? [];
    }

    const totalPages = Math.ceil(first.total / 100);
    const pages: string[][] = [first.paths];
    let next = 1;

    await Promise.all(
      Array.from({ length: Math.min(concurrency, totalPages - 1) }, async () => {
        while (next < totalPages) {
          const pageIndex = next++;
          const page = await fetchPage(pageIndex);
          if (page) {
            pages[pageIndex] = page.paths;
          }
        }
      })
    );

    return pages.flat();
  }
}
