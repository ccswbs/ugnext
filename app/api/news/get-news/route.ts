import { NextRequest, NextResponse } from "next/server";
import { NewsNode } from "@/data/drupal/news";
import { getCdnCacheHeaders } from "@/lib/cdn-cache";

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const page: number = Math.ceil(parseInt(params.get("page") ?? "0", 10));
  const pageSize: number = Math.ceil(parseInt(params.get("size") ?? "20", 10));
  const query: string = params.get("query") ?? "";

  const units: string[] = (params.get("units") ?? "")
    .split(",")
    .map((type) => type.trim())
    .filter(Boolean);

  const categories: string[] = (params.get("categories") ?? "")
    .split(",")
    .map((type) => type.trim())
    .filter(Boolean);

  const tags: string[] = (params.get("tags") ?? "")
    .split(",")
    .map((type) => type.trim())
    .filter(Boolean);

  try {
    const data = await NewsNode.search({
      page,
      pageSize,
      units,
      query,
      categories,
      tags,
    });

    const headers = await getCdnCacheHeaders({
      tags: NewsNode.getSearchCacheTags({ units, categories, tags }, data.results),
      varyQuery: ["page", "size", "query", "units", "categories", "tags"],
    });

    return NextResponse.json(data, { headers });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
