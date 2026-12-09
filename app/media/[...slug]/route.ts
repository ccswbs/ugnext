import { NextRequest, NextResponse } from "next/server";
import { getMediaPathById } from "@/data/drupal/media";

type Context = {
  params: Promise<{ slug: string[] }>;
};

/**
 * Redirects `/media/<id>` to the media's file.
 *
 * This is a route handler rather than a page so it can send a real 308 redirect. With Cache Components, a page has to
 * read `params` inside Suspense, so it streams a 200 response and a redirect from it becomes a client-side one.
 */
export async function GET(request: NextRequest, { params }: Context) {
  const { slug } = await params;
  const id = slug[0];
  const path = /^\d+$/.test(id) ? await getMediaPathById(id) : null;

  if (!path) {
    return new NextResponse("Not found", { status: 404 });
  }

  return NextResponse.redirect(new URL(path, request.url), 308);
}
