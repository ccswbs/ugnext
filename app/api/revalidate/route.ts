import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { draftMode } from "next/headers";
import { getRoute } from "@/data/drupal/route";
import { getCacheTagsToRevalidate } from "@/data/drupal/revalidation";

function toList(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number") {
    return String(value)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (Array.isArray(value)) {
    return value.flatMap(toList);
  }

  return [];
}

async function revalidate(paths: string[] = [], tags: string[] = []) {
  // Drupal only reports which path changed, so work out the tags that depend on the content at that path.
  for (const path of paths) {
    tags.push(...(await getCacheTagsToRevalidate(path)));
  }

  tags = [...new Set(tags)];

  for (const path of paths) {
    const route = await getRoute(path);

    if (route && route.__typename === "RouteInternal" && route.entity) {
      switch (route.entity.__typename) {
        case "NodeUndergraduateRequirement":
          paths.push("/programs/undergraduate/requirements/[...slug]");
          break;
      }
    }
  }

  // Expire immediately rather than stale-while-revalidate, so editors see their change on the first reload instead of
  // the second.
  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }

  for (const path of paths) {
    if (/(^|\/)\[(?:\.\.\.)?[A-Za-z0-9_-]+](?=\/|$)/.test(path)) {
      revalidatePath(path, "page");
    } else {
      revalidatePath(path);
    }
  }

  return NextResponse.json({ message: "Revalidation successful.", tags, paths });
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const secret = searchParams.get("secret");
  const { isEnabled } = await draftMode();

  if (secret !== process.env.DRUPAL_REVALIDATE_SECRET && !isEnabled) {
    return NextResponse.json({ message: "Invalid secret or you are not in draft mode." }, { status: 401 });
  }

  const pathParam = searchParams.get("path");

  return await revalidate(pathParam ? [pathParam] : [], toList(searchParams.get("tags")));
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const secret = body.secret;
  const { isEnabled } = await draftMode();

  if (secret !== process.env.DRUPAL_REVALIDATE_SECRET && !isEnabled) {
    return NextResponse.json({ message: "Invalid secret or you are not in draft mode." }, { status: 401 });
  }

  return await revalidate(typeof body.path === "string" ? [body.path] : [], toList(body.tags));
}
