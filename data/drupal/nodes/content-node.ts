import type { Metadata } from "next";
import { getEntityCacheTag } from "@/lib/cache-tags";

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
 * The static side of a content node class, e.g. `BasicPageNode`.
 *
 * TypeScript has no `abstract static`, so each subclass checks itself against this with
 * `BasicPageNode satisfies ContentNodeClass<ProcessedBasicPage>;`. A missing or mistyped method is then a type error.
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
   * The tags to revalidate when Drupal reports this node changed: its own tags, its type's list tag, and the tags of
   * any terms that lists of this type filter by.
   */
  getRevalidationTags(data: TData): string[];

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
   * Cache tags for taxonomy terms, e.g. `TermUnit-12`. Terms without an id are skipped.
   */
  static termTags(terms: readonly { __typename: string; id?: string | null }[]) {
    return terms.filter((term) => term.id).map((term) => getEntityCacheTag(term.__typename, term.id as string));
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
}
