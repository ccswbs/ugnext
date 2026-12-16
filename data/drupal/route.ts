import { getClient, handleGraphQLError } from "@/lib/apollo";
import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { RouteQuery } from "@/lib/graphql/types";
import { getMenuLinkByURI } from "@/data/drupal/primary-navigation";
import type { Link } from "@/lib/graphql/schema-types";
import { Metadata } from "next";
import { cacheTag } from "next/cache";
import { ContentNode } from "@/data/drupal/nodes/content-node";

export type Route = NonNullable<RouteQuery["route"]>;

export type RouteEntity = NonNullable<
  (Awaited<ReturnType<typeof getRoute>> & { __typename: "RouteInternal" })["entity"]
>;

const ROUTE_INTERNAL_FRAGMENT = gql(/* gql */ `
  fragment InternalRoute on RouteInternal {
    entity {
      __typename
      ... on NodeArticle {
        uuid
        id
        title
      }
      ... on NodeCallToAction {
        uuid
        id
        title
      }
      ... on NodeCareer {
        uuid
        id
        title
      }
      ... on NodeCourse {
        uuid
        id
        title
      }
      ... on NodeCustomFooter {
        uuid
        id
        title
      }
      ... on NodeEmployer {
        uuid
        id
        title
      }
      ... on NodeEvent {
        uuid
        id
        title
      }
      ... on NodePage {
        uuid
        id
        title
      }
      ... on NodeProfile {
        uuid
        id
        title
      }
      ... on NodeSpotlight {
        uuid
        id
        title
      }
      ... on NodeTestimonial {
        uuid
        id
        title
      }
      ... on NodeUserDocumentation {
        uuid
        id
        title
      }
      ... on NodeUndergraduateProgram {
        uuid
        id
        title
      }
      ... on NodeUndergraduateDegree {
        uuid
        id
        title
      }
      ... on NodeNews {
        uuid
        id
        title
      }
      ... on TermPrimaryNavigation {
        uuid
        id
        name
        customFooter {
          __typename
          id
        }
      }
      ... on TermUndergraduateStudentType {
        uuid
        id
        name
        weight
        path
      }
      ... on TermAdmissionLocation {
        uuid
        id
        name
        weight
        path
        type
      }
      ... on NodeUndergraduateRequirement {
        uuid
        id
        title
      }
      ... on TermProfileType {
        uuid
        id
        name
      }
    }
  }
`);

const ROUTE_REDIRECT_FRAGMENT = gql(/* gql */ `
  fragment RedirectRoute on RouteRedirect {
    status
    url
  }
`);

/**
 * Looks up the Drupal route for a path without caching. Used by `getRoute` and by revalidation, which needs the
 * current data.
 *
 * The route only carries what's needed to find the entity (typename, ids, title) and a few fields older callers rely
 * on. Content types with a node class (see `data/drupal/nodes`) get everything else from the class's `fetch`.
 */
export async function loadRoute(url: string) {
  const client = getClient();
  const showUnpublished = await showUnpublishedContent();

  async function _getRoute(showUnpublished: boolean) {
    const { data, error } = await client.query({
      query: gql(/* gql */ `
        query Route($path: String!, $revision: ID = "current") {
          route(path: $path, revision: $revision) {
            __typename
            ...InternalRoute
            ...RedirectRoute
          }
        }
      `),
      variables: {
        path: url,
        revision: showUnpublished ? "latest" : "current",
      },
    });

    if (error) {
      handleGraphQLError(error);
    }

    // No data without an error means the request did not complete properly. Throw so this isn't treated (and cached) as a 404.
    if (!data) {
      handleGraphQLError(error);
    }

    // For some reason, if we are looking for the latest revision and the entity has no revisions, the route is found, but the entity is null.
    // We need to query again with the current revision.
    if (showUnpublished && data.route?.__typename === "RouteInternal" && data.route.entity === null) {
      return _getRoute(false);
    }

    switch (data.route?.__typename) {
      case "RouteInternal":
      case "RouteRedirect":
        return data?.route;
      default:
        return null;
    }
  }

  return _getRoute(showUnpublished ?? false);
}

/**
 * Cached `loadRoute`, tagged with the entity the path points to (e.g. `NodePage-123`), so revalidating an entity's tag
 * also refreshes its route lookup. In draft mode the cache is bypassed.
 */
export async function getRoute(url: string) {
  "use cache";

  const route = await loadRoute(url);

  if (route?.__typename === "RouteInternal" && route.entity && "id" in route.entity) {
    cacheTag(ContentNode.getEntityCacheTag(route.entity.__typename, route.entity.id));
  }

  return route;
}

/**
 * Metadata for content types that don't have a node class yet: just the entity's title.
 * Types with a node class provide their own through `getMetadata`.
 */
export async function getRouteMetadata(url: string): Promise<Metadata> {
  const route = await getRoute(url);

  if (route?.__typename !== "RouteInternal" || !route.entity || !("title" in route.entity)) {
    return {};
  }

  return { title: route.entity.title };
}

export async function checkIsEntityInMenu(
  entity_id: string,
  entity_path: string | null | undefined,
  primary_navigation: string | undefined
) {
  if (primary_navigation) {
    const entityNodeURL = entity_id ? `node/${entity_id}` : null;
    const checkMenuForEntityID = entityNodeURL ? await getMenuLinkByURI(entityNodeURL, primary_navigation) : null;

    // Check both node URL and path URL
    if (!checkMenuForEntityID || checkMenuForEntityID?.length === 0) {
      const checkMenuForEntityPath = entity_path ? await getMenuLinkByURI(entity_path, primary_navigation) : null;
      if (!checkMenuForEntityPath || checkMenuForEntityPath?.length === 0) {
        return false;
      }
    }
  }
  return true;
}

function filterBreadcrumbs(breadcrumbs: Link[], currentPage: { title: string }) {
  // Filter out elements without titles and the root from Breadcrumb Path
  let breadcrumbPath = breadcrumbs.filter((breadcrumb) => {
    if (!breadcrumb.title) {
      return false;
    }
    return breadcrumb.url !== "/";
  });

  // Remove last breadcrumb item if same as current page
  if (breadcrumbPath.length > 0) {
    const lastBreadcrumbItem = breadcrumbPath[breadcrumbPath.length - 1];
    if (currentPage.title === lastBreadcrumbItem?.title && lastBreadcrumbItem?.url === "") {
      if (breadcrumbPath.length > 1) {
        // pop returns undefined if only one item
        breadcrumbPath.pop();
      } else {
        breadcrumbPath = [];
      }
    }
  }

  return breadcrumbPath;
}

/**
 * Menu-based breadcrumbs for a path, within a primary navigation's menu.
 *
 * Pass the page's `entity` (its node id and path) when it's known, so the checks for whether the page is in the menu
 * run in the same request as the breadcrumbs, instead of one after another afterwards.
 */
// Route assumes we are using Menu-generated Breadcrumbs instead of Path-based Breadcrumbs
export async function getRouteBreadcrumbs(
  url: string,
  primary_navigation: string | undefined,
  entity?: { id: string; path?: string | null }
) {
  const client = getClient();
  const breadcrumbsQuery = gql(/* gql */ `
    query RouteBreadcrumbs(
      $path: String!
      $revision: ID = "current"
      $checkMenu: Boolean = false
      $menuName: String!
      $nodeUri: String!
      $pathUri: String!
    ) {
      menuLinkByNode: menuLinkContent(filter: { link__uri: $nodeUri, menu_name: $menuName }) @include(if: $checkMenu) {
        results {
          id
        }
      }
      menuLinkByPath: menuLinkContent(filter: { link__uri: $pathUri, menu_name: $menuName }) @include(if: $checkMenu) {
        results {
          id
        }
      }
      route(path: $path, revision: $revision) {
        __typename
        ... on RouteInternal {
          breadcrumbs {
            __typename
            title
            url
            internal
          }
          entity {
            ... on NodeArticle {
              title
            }
            ... on NodeCallToAction {
              title
            }
            ... on NodeCareer {
              title
            }
            ... on NodeCourse {
              title
            }
            ... on NodeCustomFooter {
              title
            }
            ... on NodeEmployer {
              title
            }
            ... on NodeEvent {
              title
            }
            ... on NodePage {
              id
              path
              title
              primaryNavigation {
                menuName
                homePage {
                  title
                  url
                }
              }
            }
            ... on NodeProfile {
              title
            }
            ... on NodeProgram {
              title
            }
            ... on NodeSpotlight {
              title
            }
            ... on NodeTestimonial {
              title
            }
          }
        }
      }
    }
  `);

  const { data, error } = await client.query({
    query: breadcrumbsQuery,
    variables: {
      path: url,
      revision: (await showUnpublishedContent()) ? "latest" : "current",
      checkMenu: Boolean(primary_navigation && entity),
      menuName: primary_navigation ?? "",
      nodeUri: entity?.id ? `node/${entity.id}` : "",
      pathUri: entity?.path ?? "",
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data) {
    return null;
  }

  if (!data.route) {
    return null;
  }

  switch (data.route?.__typename) {
    case "RouteInternal":
      if (!data.route.entity || !("title" in data.route.entity) || !Array.isArray(data.route.breadcrumbs)) {
        return null;
      }

      let currentPage = {
        title: data.route.entity.title,
      };

      let breadcrumbPath = filterBreadcrumbs(data.route.breadcrumbs, currentPage);

      /* ---- Handle Basic Pages with Primary Navigation Homepage URL --- */
      if (data.route.entity.__typename === "NodePage" && data.route.entity.primaryNavigation?.homePage) {
        const primaryNavigationHome = {
          title: data.route.entity.primaryNavigation?.homePage?.title,
          url: data.route.entity.primaryNavigation?.homePage?.url,
        };

        /* ---- Handle pages that are NOT in the menu --- */
        // If page NOT in menu, return [Primary Nav Home > currentPage]
        // The menu checks ran with the breadcrumbs when the caller passed the entity. Otherwise, look them up now.
        const isPageInMenu =
          primary_navigation && entity
            ? (data.menuLinkByNode?.results?.length ?? 0) > 0 ||
              (Boolean(entity.path) && (data.menuLinkByPath?.results?.length ?? 0) > 0)
            : await checkIsEntityInMenu(data.route.entity.id, data.route.entity.path, primary_navigation);
        if (!isPageInMenu) {
          return [primaryNavigationHome];
        }

        // Only add Primary Nav Homepage URL if NOT already at start of breadcrumbPath
        if (primaryNavigationHome && breadcrumbPath[0]?.url !== primaryNavigationHome.url) {
          // If Primary Nav Home and currentPage are SAME, only return [ Primary Nav Home ]
          if (primaryNavigationHome.title === currentPage.title && breadcrumbPath.length === 0) {
            return [primaryNavigationHome];
          }

          /* ---- Handle pages in MULTIPLE MENUS --- */
          // Pages in multiple menus can have breadcrumb path from a different menu than Primary Navigation
          // If page in multiple menus, return [Primary Nav Home > currentPage]
          if (data.route.entity.primaryNavigation?.menuName !== primary_navigation) {
            return [primaryNavigationHome];
          }

          // Default return
          return [primaryNavigationHome, ...breadcrumbPath];
        }
      }

      // Handle content without Primary Navigation
      return [...breadcrumbPath];
    default:
      return null;
  }
}
