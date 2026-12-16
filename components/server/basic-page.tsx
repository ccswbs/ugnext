import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Footer } from "@uoguelph/react-components/footer";
import { Header } from "@/components/server/header";
import { BasicPageNode, type ProcessedBasicPage } from "@/data/drupal/basic-page";
import { Breadcrumbs } from "@/components/server/breadcrumbs";
import { Hero, HeroTitle, HeroVideo } from "@uoguelph/react-components/hero";
import Image from "next/image";
import { Container } from "@uoguelph/react-components/container";
import { Typography } from "@uoguelph/react-components/typography";
import { WidgetSelector } from "@/components/client/widgets/widget-selector";
import React from "react";
import { CustomFooter } from "@/components/server/custom-footer";
import { cacheTag } from "next/cache";
import { DraftModeSiteButton } from "@/components/client/draft-mode/draft-mode-site-button";

export type BasicPageProps = {
  page: ProcessedBasicPage;
  pre?: React.ReactNode;
  post?: React.ReactNode;
};

/**
 * Fetches and renders the page's breadcrumbs. A component of its own so the lookup runs alongside the header, footer
 * and widgets instead of holding them up.
 */
async function PageBreadcrumbs({ page }: { page: ProcessedBasicPage }) {
  const breadcrumbs = await BasicPageNode.getBreadcrumbs(page);
  return <Breadcrumbs items={breadcrumbs} />;
}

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
              <HeroVideo
                key={`hero-video-${widget.video.name}`}
                src={widget.video.url}
                title={widget.video.name}
                transcript={widget.video.transcript?.url}
              />
            ))}
        </Hero>

        <PageBreadcrumbs page={content} />
      </>
    );
  }

  return (
    <>
      <PageBreadcrumbs page={content} />

      <Container>
        <Typography type="h1" as="h1">
          {content?.title}
        </Typography>
      </Container>
    </>
  );
}

/**
 * Renders a basic page, including its header, breadcrumbs and footer.
 *
 * The rendered output is cached and tagged with the page's cache tags (e.g. `NodePage-123`), so the data fetched by
 * the components below it (menus, breadcrumbs, custom footer, widgets) is cached with the page.
 * `pre` and `post` are passed through without becoming part of the cache key.
 */
export async function BasicPage({ page, pre, post }: BasicPageProps) {
  "use cache";

  cacheTag(...BasicPageNode.getCacheTags(page));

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

      {page.primaryNavigation && <DraftModeSiteButton primaryNavigation={page.primaryNavigation} />}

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
