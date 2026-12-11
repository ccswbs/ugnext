import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { getClient, handleGraphQLError } from "@/lib/apollo";
import type { FullProfile } from "@/lib/types";
import type { PartialProfileFragment, ProfileFragment, ProfileTypeFragment } from "@/lib/graphql/types";
import { cacheLife, cacheTag } from "next/cache";
import { ContentNode, type Breadcrumb, type PageNodeClass } from "@/data/drupal/nodes/content-node";
import { getRouteBreadcrumbs } from "@/data/drupal/route";

// GraphQL Response Types
interface PageInfo {
  total: number;
  pageSize: number;
}

interface ProfilesResponse {
  profiles: {
    results: FullProfile[];
    pageInfo: PageInfo;
  };
}

// Configuration constants
const DEFAULT_PAGE_SIZE = 20; // Match your Drupal backend configuration
const MAX_PAGE_SIZE = 100; // Reasonable maximum to prevent overwhelming requests

export const PROFILE_FRAGMENT = gql(/* gql */ `
  fragment Profile on NodeProfile {
    status
    id
    title
    path
    profileFirstName
    primaryNavigation {
      ...Navigation
    }
    centralLoginId
    credentials
    directoryEmail
    directoryOffice
    directoryPhone
    uniwebId
    acceptingNewGrads
    body {
      processed
      summary
    }
    customLink {
      title
      url
    }
    profileJobTitle
    profileType {
      ...ProfileType
    }
    profileUnit {
      ...Unit
    }
    profileFields {
      label {
        processed
        value
      }
      value {
        processed
        value
      }
    }
    profileResearchAreas {
      ...Research
    }
    profileSections {
      ... on ParagraphProfilePart {
        id
        profilePartText {
          processed
        }
        profilePartLabel
      }
      ... on ParagraphUniwebPart {
        uniwebSelect {
          name
        }
      }
    }
    profilePicture {
      ...Image
    }
    tags {
      ...Tag
    }
  }
`);

export async function getProfileTypes() {
  const client = getClient();
  const { data } = await client.query({
    query: gql(/* GraphQL */ `
      query GetProfileTypes {
        taxonomyTerms(filter: { vid: "profile_type" }) {
          results {
            ... on TermProfileType {
              id
              name
            }
          }
        }
      }
    `),
  });

  if (!(data as any)?.taxonomyTerms?.results) {
    return [];
  }

  return (data as any).taxonomyTerms.results;
}

/**
 * Get profile type ID by name
 */
export async function getProfileTypeIdByName(profileTypeName: string): Promise<string | null> {
  try {
    const profileTypes = await getProfileTypes();
    const profileType = profileTypes.find((type: any) => type.name === profileTypeName);
    return profileType?.id || null;
  } catch (error) {
    console.error(`Error finding profile type ID for "${profileTypeName}":`, error);
    return null;
  }
}

export const PROFILE_PAGE_SIZES = [5, 10, 20, 25, 50];

export type ProfileSearchOptions = {
  /* The results of the search are paginated, so we specify which page to fetch. */
  page: number;
  /* The number of results to fetch per page. */
  pageSize: number;
  /* This string will be used in a full-text search on the first name and last name of the profile. */
  queryByName: string;
  /* This string will be used in a full-text search on the research areas of the profile. */
  queryByResearchArea: string;
  /* The IDs of each unit to filter by. If not provided, all units will be included. */
  units: string[];
  /* The IDs of each profile type to filter by. If not provided, all types will be included. */
  types: string[];
  /* Filter by whether the profile is accepting graduate students. Leave as null to include both */
  isAcceptingGraduateStudents: boolean | null;
};

export const PARTIAL_PROFILE_FRAGMENT = gql(/* gql */ `
  fragment PartialProfile on NodeProfile {
    id
    title
    profileJobTitle
    path
    acceptingNewGrads
    profilePicture {
      ... on MediaImage {
        image {
          alt
          variations(styles: PROFILES) {
            width
            url
            height
          }
        }
      }
    }
  }
`);

export type PartialProfileData = NonNullable<PartialProfileFragment>;

export type ProfileType = NonNullable<ProfileTypeFragment>;

export type Unit = {
  __typename: "TermUnit";
  id: string;
  acronym: string;
  name: string;
  parent?: { name: string; acronym?: string } | null;
};

export async function getAllUnits(): Promise<Unit[]> {
  "use cache";
  cacheTag("TermUnit");

  const client = getClient();

  const { data, error } = await client.query({
    query: gql(/* GraphQL */ `
      query GetAllUnits {
        termUnits(first: 100) {
          edges {
            node {
              ...Unit
            }
          }
        }
      }
    `) as any,
  });

  // Throw rather than return [], so a backend failure doesn't get cached as a faculty search page with no units.
  if (error) {
    handleGraphQLError(error);
  }

  if ((data as any)?.termUnits?.edges) {
    const units = (data as any).termUnits.edges.map((edge: any) => edge.node) as Unit[];

    // Sort units alphabetically by name
    return units.sort((a, b) => a.name.localeCompare(b.name));
  }

  console.warn("No units found in termUnits query");
  cacheLife("minutes");
  return [];
}

/**
 * Sorts and removes duplicates so equivalent filters share one cache entry.
 */
function normalizeFilter(ids: string[]) {
  return [...new Set(ids)].sort();
}

/**
 * Profiles (`NodeProfile`).
 */
export class ProfileNode extends ContentNode {
  static readonly typename = "NodeProfile";

  /**
   * Fetches a profile by its node id, without caching. In draft mode, fetches the latest revision and includes
   * unpublished profiles.
   */
  static async load(id: string): Promise<ProfileFragment | null> {
    const showUnpublished = await showUnpublishedContent();
    const client = getClient();

    const { data, error } = await client.query({
      query: gql(/* gql */ `
        query ProfileContent($id: ID!, $revision: ID = "current") {
          nodeProfile(id: $id, revision: $revision) {
            ...Profile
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

    if (!data?.nodeProfile) {
      return null;
    }

    if (!data.nodeProfile.status && !showUnpublished) {
      return null;
    }

    return data.nodeProfile;
  }

  /**
   * Cached `load`, tagged with the profile's cache tags (e.g. `NodeProfile-123`). In draft mode the cache is bypassed.
   */
  static async fetch(id: string): Promise<ProfileFragment | null> {
    "use cache";

    const profile = await ProfileNode.load(id);

    if (!profile) {
      // Covers missing and unpublished profiles. Keep these briefly so a profile that is published shows up soon,
      // even without a revalidation.
      cacheTag(ContentNode.getEntityCacheTag(ProfileNode.typename, id));
      cacheLife("minutes");
      return null;
    }

    cacheTag(...ProfileNode.getCacheTags(profile));
    return profile;
  }

  /**
   * The profile's own tag, e.g. `NodeProfile-123`.
   */
  static getCacheTags(profile: ProfileFragment) {
    return [
      ContentNode.getEntityCacheTag(profile.__typename, profile.id),
      ...ContentNode.primaryNavigationTags(profile.primaryNavigation),
    ];
  }

  /**
   * Menu-based breadcrumbs for the profile.
   */
  static async getBreadcrumbs(profile: ProfileFragment): Promise<Breadcrumb[]> {
    if (!profile.path) {
      return [];
    }

    const breadcrumbs = await getRouteBreadcrumbs(profile.path, undefined);
    return (breadcrumbs ?? []).map((breadcrumb) => ({ title: breadcrumb.title ?? "", url: breadcrumb.url }));
  }

  /**
   * The profile's own tag, the `NodeProfile` list tag, and the tags of its current units and types, so profile
   * searches filtered by any of them are refreshed. Queries only the terms.
   */
  static async getRevalidationTags(id: string) {
    const tags = ContentNode.baseRevalidationTags(ProfileNode.typename, id);
    const { data, error } = await getClient().query({
      query: gql(/* gql */ `
        query ProfileRevalidationTerms($id: ID!) {
          nodeProfile(id: $id) {
            profileUnit {
              __typename
              id
            }
            profileType {
              __typename
              id
            }
          }
        }
      `),
      variables: { id },
    });

    if (error) {
      console.error(`GraphQL Error: failed to retrieve terms for profile ${id}:\n\t${error}\n`);
    }

    if (!data?.nodeProfile) {
      return tags;
    }

    const { profileUnit, profileType } = data.nodeProfile;
    return [...tags, ...ContentNode.termTags([...(profileUnit ?? []), ...(profileType ?? [])])];
  }

  static getMetadata(profile: ProfileFragment) {
    return ContentNode.buildMetadata({ title: profile.title });
  }

  /**
   * Paths of every published profile, cached for days and tagged `NodeProfilePaths`.
   */
  static async getAllPaths() {
    "use cache";
    cacheLife("days");
    cacheTag(`${ProfileNode.typename}-Paths`);

    const client = getClient();
    const pathQuery = gql(/* gql */ `
      query ProfilePagePaths($page: Int!) {
        content(filter: { type: "profile", status: true }, page: $page, pageSize: 100) {
          pageInfo {
            total
          }
          results {
            __typename
            ... on NodeProfile {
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
          .map((node) => (node.__typename === "NodeProfile" ? node.path : null))
          .filter((path): path is string => typeof path === "string"),
      };
    });
  }

  /**
   * Searches profiles by name, research area, unit, type and whether they accept graduate students.
   * Throws if the options are invalid.
   *
   * Results are cached and tagged so they refresh when matching profiles change:
   * - Each unit and type in the filter (e.g. `TermUnit-12`, `TermProfileType-3`), which a profile's revalidation tags
   *   include.
   * - Each profile in the results (e.g. `NodeProfile-123`), so edits to a listed profile show up.
   * - `NodeProfile` when there are no unit or type filters, since any profile could appear in those results.
   */
  static async search(options: ProfileSearchOptions) {
    const { page, pageSize, queryByName, queryByResearchArea } = options;

    // Validate filter options
    if (isNaN(page) || page < 0) {
      throw new Error("Page must be a positive integer.");
    }

    if (!PROFILE_PAGE_SIZES.includes(pageSize)) {
      throw new Error(`Invalid page size: ${pageSize}. Valid page sizes are: ${PROFILE_PAGE_SIZES.join(", ")}`);
    }

    if (queryByName.length > 128) {
      throw new Error("queryByName must not be longer than 128 characters.");
    }

    if (queryByResearchArea.length > 128) {
      throw new Error("queryByResearchArea must not be longer than 128 characters.");
    }

    return searchProfiles({
      ...options,
      queryByName: queryByName.trim(),
      queryByResearchArea: queryByResearchArea.trim(),
      units: normalizeFilter(options.units),
      types: normalizeFilter(options.types),
    });
  }

  /**
   * The cache tags of a search: a tag per unit and profile type filtered by (or the `NodeProfile` list tag with no
   * filters), plus each result's own tag. The cached search carries these, and `/api/profiles/get-profiles` sends them
   * to the CDN so `revalidateTag` purges both.
   */
  static getSearchCacheTags(
    options: Pick<ProfileSearchOptions, "units" | "types">,
    results: readonly { __typename: string; id: string }[]
  ) {
    const termTags = [
      ...options.units.map((id) => ContentNode.getEntityCacheTag("TermUnit", id)),
      ...options.types.map((id) => ContentNode.getEntityCacheTag("TermProfileType", id)),
    ];

    return [
      ...(termTags.length > 0 ? termTags : [ProfileNode.typename]),
      ...results.map((result) => ContentNode.getEntityCacheTag(result.__typename, result.id)),
    ];
  }

  /**
   * The first four profile types, by weight.
   */
  static async getTypes() {
    "use cache";
    cacheTag("TermProfileType");

    const client = getClient();
    const { data, error } = await client.query({
      query: gql(/* gql */ `
        query AllProfileTypes {
          termProfileTypes(first: 4, sortKey: WEIGHT) {
            nodes {
              ...ProfileType
            }
          }
        }
      `),
    });

    if (error) {
      handleGraphQLError(error);
    }

    if (!data) {
      return [];
    }

    if (!data.termProfileTypes) {
      return [];
    }

    return data.termProfileTypes.nodes as ProfileType[];
  }
}

ProfileNode satisfies PageNodeClass<ProfileFragment>;

/**
 * Cached search behind `ProfileNode.search`. Only call it with validated, normalized options: the cache key comes
 * from the arguments as passed, so un-normalized filters would create duplicate entries.
 */
async function searchProfiles(options: ProfileSearchOptions) {
  "use cache";

  const showUnpublished = await showUnpublishedContent();
  const client = getClient();
  const { page, pageSize, queryByName, queryByResearchArea, units, types, isAcceptingGraduateStudents } = options;

  // Filter tags now, so even a failed search refreshes when the filters' content changes.
  cacheTag(...ProfileNode.getSearchCacheTags({ units, types }, []));

  const { data, error } = await client.query({
    query: gql(/* gql */ `
      query ProfileSearch(
        $queryByName: String = ""
        $queryByResearchArea: String = ""
        $page: Int = 0
        $size: Int = 20
        $units: [String] = []
        $types: [String] = []
        $status: Boolean = null
        $acceptingNewGrads: Boolean = null
      ) {
        profileSearch(
          filter: {
            queryByName: $queryByName
            queryByResearchArea: $queryByResearchArea
            units: $units
            types: $types
            status: $status
            accepting_new_grads: $acceptingNewGrads
          }
          page: $page
          pageSize: $size
        ) {
          results {
            ...PartialProfile
          }
          pageInfo {
            total
          }
        }
      }
    `),
    variables: {
      page: page,
      size: pageSize,
      units: units,
      types: types,
      queryByName: queryByName,
      queryByResearchArea: queryByResearchArea,
      status: showUnpublished ? null : true,
      acceptingNewGrads: isAcceptingGraduateStudents,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data) {
    return { results: [], totalPages: 0 };
  }

  if (!data.profileSearch) {
    return { results: [], totalPages: 0 };
  }

  let results: PartialProfileData[] = data.profileSearch.results;

  if (showUnpublished) {
    // The search database only indexes the current revision of a node, so we need to fetch the latest revision.
    // Map each result to its latest revision.
    // Unfortunately, this means making a request for each result individually.
    // This is not ideal as it is bad for performance,
    // but it is the best we can do for now,
    // and since this will only be used in draft mode or the dev server, it should be fine.

    const latestRevisionQuery = gql(/* gql */ `
      query LatestRevisionProfile($id: ID!) {
        nodeProfile(id: $id, revision: "latest") {
          ...PartialProfile
        }
      }
    `);

    results = await Promise.all(
      results.map(async (result) => {
        const { data } = await client.query({
          query: latestRevisionQuery,
          variables: { id: result.id },
        });

        if (!data || !data.nodeProfile) {
          console.warn(`Failed to fetch latest revision for profile ${result.id}, falling back to original result`);
          return result;
        }

        return data.nodeProfile;
      })
    );
  }

  cacheTag(...ProfileNode.getSearchCacheTags({ units, types }, results));

  return {
    results: results,
    totalPages: Math.ceil(data.profileSearch.pageInfo.total / options.pageSize),
    total: data.profileSearch.pageInfo.total,
  };
}
