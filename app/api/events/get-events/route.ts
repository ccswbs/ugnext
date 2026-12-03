import { NextRequest, NextResponse } from "next/server";
import { getFilteredEvents } from "@/data/drupal/events";

const parseList = (value: string | null) =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  const page: number = Math.ceil(parseInt(params.get("page") ?? "0", 10));
  const pageSize: number = Math.ceil(parseInt(params.get("size") ?? "20", 10));

  try {
    const data = await getFilteredEvents({
      page,
      pageSize,
      query: params.get("query") ?? "",
      units: parseList(params.get("units")),
      cost: parseList(params.get("cost")),
    });

    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}
