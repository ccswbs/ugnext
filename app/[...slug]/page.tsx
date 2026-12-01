import { getRoute, getRouteMetadata } from "@/data/drupal/route";
import { Metadata, ResolvingMetadata } from "next";
import { BasicPage } from "@/components/server/basic-page";
import { Profile } from "@/components/server/profile";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { BasicPageNode } from "@/data/drupal/basic-page";
import { getPageNode } from "@/data/drupal/nodes";
import { NewsNode } from "@/data/drupal/news";
import { ProfileNode } from "@/data/drupal/profile";
import { News } from "@/components/server/news";
import { Suspense } from "react";
import Loading from "@/app/loading";

type Props = {
  params: Promise<{ slug: string[] }>;
};

// With Cache Components, generateStaticParams must return at least one param so Next.js can validate the route at build
// time. When no basic pages are prebuilt, we return a path that doesn't exist in Drupal and renders the 404 page.
// Every other path is rendered on demand.
const PLACEHOLDER_PARAMS = [{ slug: ["__placeholder__"] }];

export async function generateStaticParams() {
  // Static exports don't use Cache Components, so an empty list is allowed there.
  const fallback = process.env.NEXT_STATIC_OUTPUT === "true" ? [] : PLACEHOLDER_PARAMS;

  if (process.env.NEXT_PREBUILD_BASIC_PAGES !== "true") {
    return fallback;
  }

  try {
    const paths = await BasicPageNode.getAllPaths();
    const params = paths.map((path) => ({
      slug: path.split("/").slice(1),
    }));

    return params.length > 0 ? params : fallback;
  } catch (error) {
    if (process.env.NEXT_STATIC_OUTPUT === "true") {
      throw error;
    }
    // If Drupal can't provide the list of paths, skip prebuilding and let pages render on demand instead of failing the build.
    console.error(
      `GraphQL Error: failed to retrieve basic page paths, pages will be rendered on demand:\n\t${error}\n`
    );
    return fallback;
  }
}

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { slug } = await params;
  const url = "/" + slug.join("/");
  const route = await getRoute(url);
  const node = route?.__typename === "RouteInternal" && route.entity ? getPageNode(route.entity.__typename) : undefined;

  // Content types with a node class provide their own metadata. The rest still come from the route query.
  if (node && route?.__typename === "RouteInternal" && route.entity && "id" in route.entity) {
    const data = await node.fetch(route.entity.id);
    return data ? node.getMetadata(data) : {};
  }

  return await getRouteMetadata(url);
}

// params is read inside Suspense so Next.js can prerender a shell for this route and serve it instantly, including for
// paths that weren't prebuilt. The rendered page is then cached for that URL.
export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <PageContent params={params} />
    </Suspense>
  );
}

async function PageContent({ params }: Props) {
  const { slug } = await params;
  const url = "/" + slug.join("/");
  const route = await getRoute(url);

  // Handle redirects to other pages.
  // Couldn't get info for this route from Drupal.
  if (!route) {
    if (slug.length === 2 && slug[0] === "news") {
      redirect("/news");
    }

    notFound();
  }

  // This page is redirecting to another, so we follow the redirect
  if (route.__typename === "RouteRedirect") {
    route.status === 301 ? permanentRedirect(route.url) : redirect(route.url);
  }

  // Most likely RouteExternal which means we should just 404
  if (route.__typename !== "RouteInternal") {
    notFound();
  }

  // No entity associated with this route so just 404
  if (!route.entity?.__typename) {
    notFound();
  }

  // We only care about Node entities, which will always be fetched with their UUID and title, so if they aren't present, 404.
  if (!("uuid" in route.entity) && !("title" in route.entity)) {
    notFound();
  }

  // Spotlights are only used on the home page, not as their own pages, so redirect to the home page.
  if (route.entity.__typename === "NodeSpotlight") {
    permanentRedirect("/");
  }

  switch (route.entity.__typename) {
    case "NodePage": {
      const page = await BasicPageNode.fetch(route.entity.id);

      if (!page) {
        if (process.env.NODE_ENV === "development" && process.env.APP_ENV !== "live") {
          console.warn(`Couldn't find content for basic page with id ${route.entity.id}`);

          if (process.env.ALWAYS_SHOW_PUBLISHED_CONTENT) {
            console.warn("It's possible this page is not published. ALWAYS_SHOW_PUBLISHED_CONTENT is set to true.");
          }
        }

        notFound();
      }

      return <BasicPage page={page} />;
    }
    case "NodeArticle":
      permanentRedirect(`/ovc/news/node/${route.entity.id}`);
      break;
    case "NodeNews": {
      const article = await NewsNode.fetch(route.entity.id);

      if (!article) {
        notFound();
      }

      if (article.externallyLinked && article.externalLink?.url) {
        redirect(article.externalLink.url);
      }

      return <News article={article} />;
    }
    case "NodeProfile": {
      const profile = await ProfileNode.fetch(route.entity.id);

      if (!profile) {
        if (process.env.NODE_ENV === "development" && process.env.APP_ENV !== "live") {
          console.warn(`Couldn't find content for profile with id ${route.entity.id}`);

          if (process.env.ALWAYS_SHOW_PUBLISHED_CONTENT) {
            console.warn("It's possible this profile is not published. ALWAYS_SHOW_PUBLISHED_CONTENT is set to true.");
          }
        }

        notFound();
      }

      return <Profile profile={profile} />;
    }
    case "NodeUndergraduateProgram":
    case "NodeUndergraduateDegree":
      permanentRedirect("/programs/undergraduate/");
      break;
    case "NodeUndergraduateRequirement":
      permanentRedirect("/programs/undergraduate/requirements/");
      break;
    default:
      if (process.env.NODE_ENV === "development" && process.env.APP_ENV !== "live") {
        console.warn(
          `Attempted to render a page with an entity type ${route.entity.__typename} but no component is set to render that type in app/[...slug]/page.tsx.`
        );
      }
      notFound();
  }
}
