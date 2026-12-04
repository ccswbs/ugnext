import type { MetadataRoute } from "next";
import { BasicPageNode } from "@/data/drupal/basic-page";
import { ProfileNode } from "@/data/drupal/profile";
import { LegacyNewsNode } from "@/data/drupal/legacy-news";
import { NewsNode } from "@/data/drupal/news";
import { connection } from "next/server";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // TODO: Decide if this is necessary.
  // Render on request rather than at build. Walking every node's paths takes longer than Next.js allows a "use cache"
  // function during prerendering. The path lists are still cached, so only the first request after they expire is slow.
  //await connection();

  const mappingFunc = (path: string) => ({ url: `https://www.uoguelph.ca${path}` });

  const basicPages = BasicPageNode.getAllPaths();
  const profiles = ProfileNode.getAllPaths();
  const legacyNews = LegacyNewsNode.getAllPaths();
  const news = NewsNode.getAllPaths();

  const paths = (await Promise.all([basicPages, profiles, legacyNews, news])).flat().map(mappingFunc);

  if (paths.length > 50000) {
    throw new Error(
      "Google has a limit of 50,000 URLs per sitemap. See https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap#generating-multiple-sitemaps for more information on splitting sitemap."
    );
  }

  return paths;
}
