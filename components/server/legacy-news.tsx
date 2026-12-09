import { LegacyNewsNode, OVC_CUSTOM_FOOTER_ID, OVC_PRIMARY_NAVIGATION_ID } from "@/data/drupal/legacy-news";
import { ContentNode } from "@/data/drupal/nodes/content-node";
import { getPrimaryNavigation } from "@/data/drupal/primary-navigation";
import type { LegacyNewsFragment } from "@/lib/graphql/types";
import { Header } from "@/components/server/header";
import { CustomFooter } from "@/components/server/custom-footer";
import { HtmlParser } from "@/components/client/html-parser";
import { DraftModeSiteButton } from "@/components/client/draft-mode/draft-mode-site-button";
import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Footer } from "@uoguelph/react-components/footer";
import { Hero, HeroTitle } from "@uoguelph/react-components/hero";
import { Typography } from "@uoguelph/react-components/typography";
import { Container } from "@uoguelph/react-components/container";
import Image from "next/image";
import { cacheTag } from "next/cache";

/**
 * Renders a legacy OVC news article within the OVC site.
 *
 * The rendered output is cached and tagged with the article's tag (e.g. `NodeArticle-123`) and the OVC primary
 * navigation's tag, so the header, footer and custom footer are cached with it.
 */
export async function LegacyNews({ article }: { article: LegacyNewsFragment }) {
  "use cache";

  cacheTag(...LegacyNewsNode.getCacheTags(article));

  const primaryNavigation = await getPrimaryNavigation(OVC_PRIMARY_NAVIGATION_ID);
  cacheTag(...ContentNode.primaryNavigationTags(primaryNavigation));

  const date = new Date(article.created.time);

  return (
    <Layout>
      <Header primaryNavigation={primaryNavigation}></Header>

      {primaryNavigation && <DraftModeSiteButton primaryNavigation={primaryNavigation} />}

      <LayoutContent container={false}>
        {article.heroImage && !article.doNotDisplayImage ? (
          <Hero
            variant="basic"
            src={article.heroImage.image.url}
            alt={article.heroImage.image.alt ?? ""}
            height={article.heroImage.image.height}
            width={article.heroImage.image.width}
            priority
            as={Image}
          >
            <HeroTitle>{article.title}</HeroTitle>
          </Hero>
        ) : (
          <Container>
            <Typography type="h1" as="h1" className="mb-0">
              {article.title}
            </Typography>
          </Container>
        )}

        <Container className="pt-4">
          <Typography type="body">
            Posted on{" "}
            {date.toLocaleString("en-US", {
              weekday: "long",
              month: "long",
              day: "2-digit",
              year: "numeric",
            })}
          </Typography>

          <div className="py-4">
            <HtmlParser key={article.id} html={article.body?.processed} instructions={undefined} />
          </div>
        </Container>
      </LayoutContent>

      <CustomFooter id={OVC_CUSTOM_FOOTER_ID} />
      <Footer></Footer>
    </Layout>
  );
}
