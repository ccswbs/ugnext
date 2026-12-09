import { LegacyNewsNode } from "@/data/drupal/legacy-news";
import { LegacyNews } from "@/components/server/legacy-news";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/app/loading";

type Props = {
  params: Promise<{ id: string }>;
};

// With Cache Components, generateStaticParams must return at least one param so Next.js can validate the route at build
// time. The placeholder isn't a node id, so it renders the 404 page. Every article is rendered on demand.
const PLACEHOLDER_PARAMS = [{ id: "__placeholder__" }];

export async function generateStaticParams() {
  // Static exports don't use Cache Components, so an empty list is allowed there.
  return process.env.NEXT_STATIC_OUTPUT === "true" ? [] : PLACEHOLDER_PARAMS;
}

/** Node ids are numeric. Anything else can't be an article, so skip the Drupal query. */
function isNodeID(id: string) {
  return /^\d+$/.test(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const article = isNodeID(id) ? await LegacyNewsNode.fetch(id) : null;

  return article ? LegacyNewsNode.getMetadata(article) : {};
}

// params is read inside Suspense so Next.js can prerender a shell for this route and serve it instantly. The rendered
// article is then cached for that URL.
export default function OVCNewsArticle({ params }: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <OVCNewsArticleContent params={params} />
    </Suspense>
  );
}

async function OVCNewsArticleContent({ params }: Props) {
  const { id } = await params;
  const article = isNodeID(id) ? await LegacyNewsNode.fetch(id) : null;

  if (!article) {
    notFound();
  }

  return <LegacyNews article={article} />;
}
