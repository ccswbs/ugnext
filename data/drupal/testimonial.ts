import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getClient, handleGraphQLError, query } from "@/lib/apollo";
import { TestimonialFragment } from "@/lib/graphql/types";
import { cacheLife, cacheTag } from "next/cache";
import { ContentNode, type ContentNodeClass } from "@/data/drupal/nodes/content-node";

export const TESTIMONIAL_TYPE_FRAGMENT = gql(/* gql */ `
  fragment TestimonialType on TermTestimonialType {
    name
  }
`);

export const TESTIMONIAL_FRAGMENT = gql(/* gql */ `
  fragment Testimonial on NodeTestimonial {
    __typename
    id
    status
    body {
      processed
    }
    profile {
      url
      title
    }
    type {
      ...TestimonialType
    }
    title
    name
    description
    image {
      ...Image
    }
  }
`);

/**
 * Testimonials (`NodeTestimonial`). They have no page of their own and are shown by testimonial slider widgets.
 */
export class TestimonialNode extends ContentNode {
  static readonly typename = "NodeTestimonial";

  /**
   * Fetches a testimonial by its node id, without caching. In draft mode, fetches the latest revision and includes
   * unpublished testimonials.
   */
  static async load(id: string): Promise<TestimonialFragment | null> {
    const showUnpublished = await showUnpublishedContent();

    const { data, error } = await query({
      query: gql(/* gql */ `
        query TestimonialContent($id: ID!, $revision: ID = "current") {
          nodeTestimonial(id: $id, revision: $revision) {
            ...Testimonial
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

    if (!data?.nodeTestimonial) {
      return null;
    }

    if (!data.nodeTestimonial.status && !showUnpublished) {
      return null;
    }

    return data.nodeTestimonial;
  }

  /**
   * Cached `load`, tagged with the testimonial's tag (e.g. `NodeTestimonial-42`). In draft mode the cache is bypassed.
   */
  static async fetch(id: string): Promise<TestimonialFragment | null> {
    "use cache";

    const testimonial = await TestimonialNode.load(id);

    if (!testimonial) {
      cacheTag(ContentNode.getEntityCacheTag(TestimonialNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...TestimonialNode.getCacheTags(testimonial));
    return testimonial;
  }

  /**
   * Cached published testimonials (and unpublished ones in draft mode) with any of the given tag term ids.
   */
  static async search({ tags = [] }: { tags?: string[] }) {
    return searchTestimonials([...new Set(tags)].sort());
  }

  /**
   * The tags for a testimonial search: a scoped tag per tag term searched for (e.g. `NodeTestimonial:TermTag-12`), so
   * tagging a testimonial with one of them refreshes the search, plus each result's own tag. Pages showing the results
   * carry these too.
   */
  static getSearchCacheTags(tags: string[], results: readonly { __typename: string; id: string }[]) {
    return [
      ...ContentNode.termTags(
        tags.map((id) => ({ __typename: "TermTag", id })),
        TestimonialNode.typename
      ),
      ...results.map((result) => ContentNode.getEntityCacheTag(result.__typename, result.id)),
    ];
  }

  /**
   * The testimonial's own tag, e.g. `NodeTestimonial-42`.
   */
  static getCacheTags(testimonial: TestimonialFragment) {
    return [ContentNode.getEntityCacheTag(testimonial.__typename, testimonial.id)];
  }

  /**
   * The testimonial's own tag and the `NodeTestimonial` list tag, plus a scoped tag for each tag term it has (e.g.
   * `NodeTestimonial:TermTag-12`), so sliders that search by those tags pick up the change.
   */
  static async getRevalidationTags(id: string) {
    const tags = ContentNode.baseRevalidationTags(TestimonialNode.typename, id);
    const { data, error } = await getClient().query({
      query: gql(/* gql */ `
        query TestimonialRevalidationTerms($id: ID!) {
          nodeTestimonial(id: $id) {
            tags {
              __typename
              ... on TermTag {
                id
              }
            }
          }
        }
      `),
      variables: { id },
    });

    if (error) {
      console.error(`GraphQL Error: failed to retrieve terms for testimonial ${id}:\n\t${error}\n`);
    }

    const terms = (data?.nodeTestimonial?.tags ?? []).filter((term) => "id" in term);
    return [...tags, ...ContentNode.termTags(terms, TestimonialNode.typename)];
  }
}

TestimonialNode satisfies ContentNodeClass<TestimonialFragment>;

/**
 * Cached testimonial search, for `TestimonialNode.search`. Expects sorted, de-duplicated ids so equal searches share a
 * cache entry.
 */
async function searchTestimonials(tags: string[]) {
  "use cache";

  const showUnpublished = await showUnpublishedContent();

  const { data, error } = await query({
    query: gql(/* gql */ `
      query TestimonialsByTag($tags: [String]) {
        testimonialsByTag(filter: { tags: $tags }) {
          results {
            ...Testimonial
          }
        }
      }
    `),
    variables: {
      tags: tags,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  const testimonials = (data?.testimonialsByTag?.results ?? []).filter(
    (testimonial): testimonial is TestimonialFragment =>
      testimonial.__typename === "NodeTestimonial" && (testimonial.status || showUnpublished)
  );

  cacheTag(...TestimonialNode.getSearchCacheTags(tags, testimonials));
  return testimonials;
}
