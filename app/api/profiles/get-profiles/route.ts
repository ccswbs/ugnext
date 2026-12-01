import { NextRequest, NextResponse } from "next/server";
import { ProfileNode } from "@/data/drupal/profile";
import { getCdnCacheHeaders } from "@/lib/cdn-cache";

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const page: number = Math.ceil(parseInt(params.get("page") ?? "0", 10));
  const pageSize: number = Math.ceil(parseInt(params.get("size") ?? "20", 10));
  const queryByName: string = params.get("queryByName") ?? "";
  const queryByResearchArea: string = params.get("queryByResearchArea") ?? "";
  const isAcceptingGraduateStudentsParam = params.get("isAcceptingGraduateStudents");
  const isAcceptingGraduateStudents =
    isAcceptingGraduateStudentsParam === "true" ? true : isAcceptingGraduateStudentsParam === "false" ? false : null;

  const units: string[] = (params.get("units") ?? "")
    .split(",")
    .map((unit) => unit.trim())
    .filter(Boolean);

  const types: string[] = (params.get("types") ?? "")
    .split(",")
    .map((type) => type.trim())
    .filter(Boolean);

  try {
    const data = await ProfileNode.search({
      page,
      pageSize,
      queryByName,
      queryByResearchArea,
      units,
      types,
      isAcceptingGraduateStudents,
    });

    const headers = await getCdnCacheHeaders({
      tags: ProfileNode.getSearchCacheTags({ units, types }, data.results),
      varyQuery: [
        "page",
        "size",
        "queryByName",
        "queryByResearchArea",
        "isAcceptingGraduateStudents",
        "units",
        "types",
      ],
    });

    return NextResponse.json(data, { headers });
  } catch (e: any) {
    console.error("Profile search failed:", e);
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
