import { NextRequest, NextResponse } from "next/server";
import { LegacyNewsNode } from "@/data/drupal/legacy-news";
import { getCdnCacheHeaders } from "@/lib/cdn-cache";

export async function GET(request: NextRequest) {
  const page = Number.parseInt(request.nextUrl.searchParams.get("page") ?? "");
  const size = Number.parseInt(request.nextUrl.searchParams.get("size") ?? "20");

  if (isNaN(page)) {
    return new Response(JSON.stringify({ error: "Invalid page parameter. Must be a number." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const data = await LegacyNewsNode.search({ page, pageSize: size });
    const headers = await getCdnCacheHeaders({
      tags: LegacyNewsNode.getSearchCacheTags(data.results),
      varyQuery: ["page", "size"],
    });

    return NextResponse.json(data, { headers });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Invalid request." }, { status: 400 });
  }
}
