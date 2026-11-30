import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Footer } from "@uoguelph/react-components/footer";
import { Header } from "@/components/server/header";
import { getPageContent, ProcessedBasicPage } from "@/data/drupal/basic-page";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/server/breadcrumbs";
import { Hero, HeroTitle, HeroVideo } from "@uoguelph/react-components/hero";
import Image from "next/image";
import { Container } from "@uoguelph/react-components/container";
import { Typography } from "@uoguelph/react-components/typography";
import { WidgetSelector } from "@/components/client/widgets/widget-selector";
import React from "react";
import { CustomFooter } from "@/components/server/custom-footer";
import { cacheTag } from "next/cache";
import { getEntityCacheTag } from "@/lib/cache-tags";

export type BasicPageProps = {
  id: string;
  pre?: React.ReactNode;
  post?: React.ReactNode;
};

function PageHero({ content }: { content: ProcessedBasicPage }) {
  if (content.image) {
    return (
      <>
        <Hero
          alt={content.image.image.alt ?? ""}
          height={content.image.image.height}
          width={content.image.image.width}
          src={content.image.image.url}
          variant="basic"
          priority
          as={Image}
        >
          <HeroTitle>{content.title}</HeroTitle>
          {content.heroWidgets
            ?.filter((widget) => widget.__typename === "ParagraphModalVideoWidget")
            .slice(0, 1)
            .map((widget) => (
              <HeroVideo key={`hero-video-${widget.video.name}`} src={widget.video.url} title={widget.video.name} transcript={widget.video.transcript?.url} />
            ))}
        </Hero>

        <Breadcrumbs
          url={content.path ?? undefined}
          primary_navigation={content.primaryNavigation?.menuName ?? undefined}
        />
      </>
    );
  }

  return (
    <>
      <Breadcrumbs
        url={content.path ?? undefined}
        primary_navigation={content.primaryNavigation?.menuName ?? undefined}
      />

      <Container>
        <Typography type="h1" as="h1">
          {content?.title}
        </Typography>
      </Container>
    </>
  );
}

export async function BasicPage({ id, pre, post }: BasicPageProps) {
  // Cached, so this is a cache hit when BasicPageContent fetches the same page below.
  const page = await getPageContent(id);

  // Couldn't fetch content for this id.
  if (!page) {
    if (process.env.NODE_ENV === "development" && process.env.APP_ENV !== "live") {
      console.warn(`Couldn't find content for basic page with id ${id}`);

      if (process.env.ALWAYS_SHOW_PUBLISHED_CONTENT) {
        console.warn("It's possible this page is not published. ALWAYS_SHOW_PUBLISHED_CONTENT is set to true.");
      }
    }

    notFound();
  }

  return <BasicPageContent id={id} pre={pre} post={post} />;
}

/**
 * Renders a basic page, including its header, breadcrumbs and footer.
 *
 * The rendered output is cached and tagged with the page's node typename and id (e.g. `NodePage-123`), so the data
 * fetched by the components below it (menus, breadcrumbs, custom footer, widgets) is cached with the page.
 * `pre` and `post` are passed through without becoming part of the cache key.
 */
async function BasicPageContent({ id, pre, post }: BasicPageProps) {
  "use cache";

  const page = await getPageContent(id);

  // BasicPage already checked that the page exists, this only narrows the type.
  if (!page) {
    notFound();
  }

  cacheTag(getEntityCacheTag(page.__typename, page.id));

  const customFooterID: string = page.primaryNavigation?.customFooter?.id ?? "";
  const { tags, units } = (page.tags ?? []).reduce(
    (acc, tag) => {
      if (tag.__typename === "TermTag") {
        acc.tags.push(tag.id);
      }

      if (tag.__typename === "TermUnit") {
        acc.units.push(tag.id);
      }
      return acc;
    },
    {
      tags: [] as string[],
      units: [] as string[],
    }
  );

  return (
    <Layout>
      <Header primaryNavigation={page.primaryNavigation}></Header>

      {/* TODO: Re-enable this once caching for linked revalidation is fixed. */ }
      {/* {page.primaryNavigation && <DraftModeSiteButton primaryNavigation={page.primaryNavigation} />} */}

      <LayoutContent container={false}>
        <PageHero content={page} />
        {page?.heroWidgets
          ?.filter((widget) => widget.__typename === "ParagraphGraduateProgramSummary")
          .slice(0, 1)
          .map((widget, index) => (
            <WidgetSelector key={index} data={widget} primaryNavigation={page.primaryNavigation} />
          ))}

        {pre && pre}

        {page?.widgets?.map((widget, index) => (
          <WidgetSelector key={index} data={widget} primaryNavigation={page.primaryNavigation} />
        ))}

        {post && post}
      </LayoutContent>

      <CustomFooter tags={tags} units={units} id={customFooterID} />
      <Footer></Footer>
    </Layout>
  );
}
