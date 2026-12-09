import { Header } from "@/components/server/header";
import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Footer } from "@uoguelph/react-components/footer";
import { OvcNewsGrid } from "@/components/client/ovc/news/ovc-news-grid";
import { Typography } from "@uoguelph/react-components/typography";
import { Container } from "@uoguelph/react-components/container";
import { Metadata } from "next";
import { CustomFooter } from "@/components/server/custom-footer";
import { getPrimaryNavigation } from "@/data/drupal/primary-navigation";
import { OVC_CUSTOM_FOOTER_ID, OVC_PRIMARY_NAVIGATION_ID } from "@/data/drupal/legacy-news";
import { ContentNode } from "@/data/drupal/nodes/content-node";
import { cacheTag } from "next/cache";

export const metadata: Metadata = {
  title: "Ontario Veterinary College News Hub",
};

// The article grid loads on the client, so the page itself only depends on the OVC primary navigation and custom
// footer. It's cached and tagged with both.
export default async function OVCNewsHub() {
  "use cache";

  const primaryNavigation = await getPrimaryNavigation(OVC_PRIMARY_NAVIGATION_ID);
  cacheTag(...ContentNode.primaryNavigationTags(primaryNavigation));

  return (
    <Layout>
      <Header primaryNavigation={primaryNavigation}></Header>

      <LayoutContent container={false}>
        <Container>
          <Typography as="h1" type="h1">
            Ontario Veterinary College News Hub
          </Typography>
        </Container>

        <OvcNewsGrid />
      </LayoutContent>

      <CustomFooter id={OVC_CUSTOM_FOOTER_ID} />
      <Footer></Footer>
    </Layout>
  );
}
