import { gql } from "@/lib/graphql";
import { handleGraphQLError, query } from "@/lib/apollo";
import { cacheTag } from "next/cache";
import { ContentNode } from "@/data/drupal/nodes/content-node";
import { drupal } from "@/lib/drupal";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { parse, type LinksetInterface } from "@drupal/linkset";
import type { MenuFragment, NavigationFragment } from "@/lib/graphql/types";

export const MENU_CONTENT_FRAGMENT = gql(/* gql */ `
  fragment MenuItem on MenuItem {
    title
    url
  }
`);

export const MENU_FRAGMENT = gql(/* gql */ `
  fragment Menu on Menu {
    items {
      ...MenuItem
      children {
        ...MenuItem
      }
    }
  }
`);

/**
 * A primary navigation term by id. Cached on its own, so pages sharing a primary navigation fetch it once, and tagged
 * with the term's tag (e.g. `TermPrimaryNavigation-5`).
 */
export async function getPrimaryNavigation(id: string) {
  "use cache";
  cacheTag(ContentNode.getEntityCacheTag("TermPrimaryNavigation", id));

  const { data, error } = await query({
    query: gql(/* gql */ `
      query PrimaryNavigationByID($id: ID!) {
        termPrimaryNavigation(id: $id) {
          ...Navigation
        }
      }
    `),
    variables: {
      id: id,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data) {
    return null;
  }

  return data.termPrimaryNavigation as NavigationFragment;
}

export async function getMenuLinkByURI(link_uri: string, menu_name: string) {
  const { data, error } = await query({
    query: gql(/* gql */ `
      query MenuLinkByURI($link_uri: String!, $menu_name: String!) {
        menuLinkContent(filter: { link__uri: $link_uri, menu_name: $menu_name }) {
          results {
            id
          }
        }
      }
    `),
    variables: {
      // @ts-ignore
      link_uri: link_uri,
      menu_name: menu_name,
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data) {
    return null;
  }

  return data.menuLinkContent?.results;
}

/**
 * The menu for a primary navigation, or `null` if it has none.
 */
export async function getMenuByPrimaryNavigation(primaryNavigation?: NavigationFragment | null) {
  if (!primaryNavigation || !primaryNavigation?.menuName || primaryNavigation.menuName === "no-menu") {
    return null;
  }

  return getMenu(primaryNavigation.menuName, primaryNavigation.id);
}

/**
 * Cached menu lookup for `getMenuByPrimaryNavigation`. Cached on its own rather than only inside each page's cache
 * entry, so rendering many pages that share a menu (e.g. when warming the cache) fetches it once instead of once per
 * page. Tagged with the primary navigation's tag (e.g. `TermPrimaryNavigation-5`), which pages using the menu carry too,
 * and a tag for the menu itself (e.g. `Menu-main`).
 */
async function getMenu(menuName: string, primaryNavigationId: string) {
  "use cache";
  cacheTag(ContentNode.getEntityCacheTag("TermPrimaryNavigation", primaryNavigationId), `Menu-${menuName}`);

  const { data, error } = await query({
    query: gql(/* gql */ `
      query MenuByName($name: MenuAvailable!) {
        menu(name: $name) {
          ...Menu
        }
      }
    `),
    variables: {
      // @ts-ignore
      name: menuName.toUpperCase().replaceAll(/-+/g, "_"),
    },
  });

  if (error) {
    handleGraphQLError(error);
  }

  if (!data) {
    return null;
  }

  return data.menu;
}

/*export async function getMenuByPrimaryNavigationLinkset(primaryNavigation?: NavigationFragment | null) {
  if (!primaryNavigation || !primaryNavigation?.menuName || primaryNavigation.menuName === "NO_MENU") {
    return null;
  }

  const name = primaryNavigation.menuName?.toLowerCase().replaceAll("_", "-");
  const showUnpublished = await showUnpublishedContent();

  const response = await drupal.fetch(`${process.env.NEXT_PUBLIC_DRUPAL_BASE_URL}/system/menu/${name}/linkset`, {
    withAuth: Boolean(showUnpublished),
    next: {
      tags: [getCacheTag(primaryNavigation)],
    },
  });

  if (!response.ok) {
    console.error(`Failed to fetch menu ${name}: ${response.statusText}`);
    return null;
  }

  const data = await response.text();
  let linkset: LinksetInterface;

  try {
    linkset = parse(data);
  } catch (error) {
    console.error(`Error parsing linkset for menu ${name}:`, error);
    return null;
  }

  const menu: MenuFragment = { __typename: "Menu", items: [] };
  const links = linkset.elements.filter((link) => {
    if ("hierarchy" in link.attributes && Array.isArray(link.attributes.hierarchy)) {
      return link.attributes.hierarchy.length < 3;
    }

    return false;
  });

  // Track which parents have had their URL added to children
  const parentUrlAdded: Record<number, boolean> = {};

  for (const link of links) {
    const href = link.href;
    const title = link.attributes.title ?? "Untitled";
    const hierarchy = (link.attributes.hierarchy ?? []) as string[];

    if (hierarchy.length === 1) {
      menu.items.push({
        __typename: "MenuItem",
        title,
        url: href,
        children: [],
      });
    } else if (hierarchy.length === 2) {
      const index = Number.parseInt(hierarchy[0]);
      // Add parent item with URL as the first child if not already added
      if (menu.items[index] && menu.items[index].url && !parentUrlAdded[index]) {
        menu.items[index].children.unshift({
          __typename: "MenuItem",
          title: menu.items[index].title,
          url: menu.items[index].url,
        });
        parentUrlAdded[index] = true;
      }
      menu.items[index]?.children?.push({
        __typename: "MenuItem",
        title,
        url: href,
      });
    }
  }

  return menu;
}*/
